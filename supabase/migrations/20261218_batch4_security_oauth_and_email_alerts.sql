-- Batch 4: Bank-Change Security Alerts, Rate Limiting, Opt-In AAL2 MFA RLS & pg_cron Schedules
-- Idempotent migration: safe to re-run in Supabase SQL Editor.

-- ============================================================================
-- PART A: BANK-CHANGE SECURITY ALERTS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_profile_bank_details_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_had_bank boolean;
  v_bank_changed boolean;
  v_masked_old text;
  v_masked_new text;
  v_label text;
BEGIN
  v_had_bank := (
    COALESCE(TRIM(OLD.bank_name), '') <> ''
    OR COALESCE(TRIM(OLD.account_number), '') <> ''
    OR COALESCE(TRIM(OLD.account_name), '') <> ''
  );

  v_bank_changed := (
    (NEW.bank_name IS DISTINCT FROM OLD.bank_name)
    OR (NEW.account_number IS DISTINCT FROM OLD.account_number)
    OR (NEW.account_name IS DISTINCT FROM OLD.account_name)
  );

  IF v_had_bank AND v_bank_changed THEN
    v_masked_old := CASE
      WHEN COALESCE(TRIM(OLD.account_number), '') = '' THEN 'none'
      ELSE '****' || RIGHT(TRIM(OLD.account_number), 4)
    END;

    v_masked_new := CASE
      WHEN COALESCE(TRIM(NEW.account_number), '') = '' THEN 'none'
      ELSE '****' || RIGHT(TRIM(NEW.account_number), 4)
    END;

    v_label := COALESCE(NULLIF(TRIM(NEW.business_name), ''), NEW.email, 'Vendor');

    BEGIN
      PERFORM public.dispatch_user_notification(
        NEW.id,
        'bank_details_updated',
        jsonb_build_object(
          'bank_name', COALESCE(NEW.bank_name, ''),
          'masked_account', v_masked_new
        ),
        '/settings'
      );

      PERFORM public.dispatch_admin_notification(
        'bank_details_changed',
        'security',
        'critical',
        'Vendor bank details updated',
        v_label || ' changed payout bank details (' || COALESCE(NEW.bank_name, 'Unknown') || ' ' || v_masked_new || ').',
        '/admin?tab=logs',
        jsonb_build_object(
          'user_id', NEW.id,
          'business_name', v_label,
          'bank_name_new', NEW.bank_name,
          'masked_account_old', v_masked_old,
          'masked_account_new', v_masked_new
        )
      );

      INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
      VALUES (
        COALESCE(auth.uid(), NEW.id),
        'bank_details_changed',
        'profiles',
        NEW.id::text,
        jsonb_build_object(
          'bank_name_old', OLD.bank_name,
          'bank_name_new', NEW.bank_name,
          'masked_account_old', v_masked_old,
          'masked_account_new', v_masked_new
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_profile_bank_details_change ON public.profiles;
CREATE TRIGGER trg_handle_profile_bank_details_change
  AFTER UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_profile_bank_details_change();

-- ============================================================================
-- PART B: DATABASE-BACKED RATE LIMITING
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL,
  subject_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_events_lookup
  ON public.rate_limit_events (bucket, subject_key, created_at DESC);

ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_and_record_rate_limit(
  p_bucket text,
  p_subject_key text,
  p_max_hits integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hits integer;
BEGIN
  IF p_bucket IS NULL OR p_subject_key IS NULL THEN
    RETURN true;
  END IF;

  SELECT COUNT(*)
  INTO v_hits
  FROM public.rate_limit_events r
  WHERE r.bucket = p_bucket
    AND r.subject_key = p_subject_key
    AND r.created_at >= (NOW() - make_interval(secs => p_window_seconds));

  IF v_hits >= p_max_hits THEN
    RETURN false;
  END IF;

  INSERT INTO public.rate_limit_events (bucket, subject_key)
  VALUES (p_bucket, p_subject_key);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_record_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cleanup_old_rate_limit_events(p_older_than_hours integer DEFAULT 24)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.rate_limit_events
  WHERE created_at < (NOW() - make_interval(hours => GREATEST(1, p_older_than_hours)));

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_old_rate_limit_events(integer) FROM PUBLIC, anon, authenticated;

-- Rate-limit triggers
CREATE OR REPLACE FUNCTION public.enforce_support_ticket_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.check_and_record_rate_limit('support_ticket_create', NEW.user_id::text, 5, 3600) THEN
    RAISE EXCEPTION 'Too many support tickets submitted recently. Please wait before opening another ticket.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_support_ticket_rate_limit ON public.support_tickets;
CREATE TRIGGER trg_enforce_support_ticket_rate_limit
  BEFORE INSERT ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_support_ticket_rate_limit();

CREATE OR REPLACE FUNCTION public.enforce_ticket_message_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.sender_role = 'vendor' THEN
    IF NOT public.check_and_record_rate_limit('ticket_message_vendor', NEW.sender_id::text, 20, 300) THEN
      RAISE EXCEPTION 'You are sending messages too quickly. Please wait a few minutes and try again.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ticket_message_rate_limit ON public.ticket_messages;
CREATE TRIGGER trg_enforce_ticket_message_rate_limit
  BEFORE INSERT ON public.ticket_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_ticket_message_rate_limit();

CREATE OR REPLACE FUNCTION public.enforce_invoice_create_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.check_and_record_rate_limit('invoice_create', NEW.seller_id::text, 30, 3600) THEN
    RAISE EXCEPTION 'Invoice creation limit reached for this hour. Please wait before creating more invoices.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_invoice_create_rate_limit ON public.invoices;
CREATE TRIGGER trg_enforce_invoice_create_rate_limit
  BEFORE INSERT ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_create_rate_limit();

CREATE OR REPLACE FUNCTION public.enforce_receipt_upload_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'receipt_uploaded' AND OLD.status IS DISTINCT FROM 'receipt_uploaded' THEN
    IF NOT public.check_and_record_rate_limit('receipt_upload', NEW.id::text, 6, 3600) THEN
      RAISE EXCEPTION 'Too many receipt upload attempts on this invoice. Please try again later.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_receipt_upload_rate_limit ON public.invoices;
CREATE TRIGGER trg_enforce_receipt_upload_rate_limit
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_receipt_upload_rate_limit();

-- ============================================================================
-- PART C: SAFE OPT-IN AAL2 RESTRICTIVE RLS POLICY FOR ENROLLED MFA USERS
-- ============================================================================

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled" ON public.admin_notifications;
CREATE POLICY "Require aal2 if MFA enrolled"
  ON public.admin_notifications
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled" ON public.notification_templates;
CREATE POLICY "Require aal2 if MFA enrolled"
  ON public.notification_templates
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled" ON public.subscription_payments;
CREATE POLICY "Require aal2 if MFA enrolled"
  ON public.subscription_payments
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled" ON public.system_logs;
CREATE POLICY "Require aal2 if MFA enrolled"
  ON public.system_logs
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

-- Notices: restrict write actions only so active vendor notice reads remain safe
DROP POLICY IF EXISTS "Require aal2 if MFA enrolled on write" ON public.notices;
CREATE POLICY "Require aal2 if MFA enrolled on write"
  ON public.notices
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled on update" ON public.notices;
CREATE POLICY "Require aal2 if MFA enrolled on update"
  ON public.notices
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

DROP POLICY IF EXISTS "Require aal2 if MFA enrolled on delete" ON public.notices;
CREATE POLICY "Require aal2 if MFA enrolled on delete"
  ON public.notices
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

-- Profiles: restrict updates only so AuthContext profile hydration never stalls before MFA challenge
DROP POLICY IF EXISTS "Require aal2 if MFA enrolled on update" ON public.profiles;
CREATE POLICY "Require aal2 if MFA enrolled on update"
  ON public.profiles
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    array[(select auth.jwt()->>'aal')] <@ (
      select case
        when count(id) > 0 then array['aal2']
        else array['aal1', 'aal2']
      end as aal
      from auth.mfa_factors
      where ((select auth.uid()) = user_id)
        and status = 'verified'
    )
  );

-- ============================================================================
-- PART D: SAFE PG_CRON SCHEDULE HOOK (OPTIONAL EXTENSION)
-- ============================================================================

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'venda-downgrade-expired-pro';
    IF v_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_job_id);
    END IF;
    PERFORM cron.schedule(
      'venda-downgrade-expired-pro',
      '15 2 * * *',
      'SELECT public.downgrade_expired_pro_accounts();'
    );

    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'venda-cleanup-rate-limits';
    IF v_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_job_id);
    END IF;
    PERFORM cron.schedule(
      'venda-cleanup-rate-limits',
      '30 2 * * *',
      'SELECT public.cleanup_old_rate_limit_events(24);'
    );
  ELSE
    RAISE NOTICE 'pg_cron extension is not installed; skipping automated cron scheduling.';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
