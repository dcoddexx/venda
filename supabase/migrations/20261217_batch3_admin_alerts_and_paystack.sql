-- Batch 3: Admin Notifications, Tab Attention Badges & Paystack Pro Subscriptions
-- Idempotent migration: safe to re-run in Supabase SQL Editor.

-- ============================================================================
-- PART A: ADMIN NOTIFICATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL,
  category text NOT NULL CHECK (category IN ('support', 'billing', 'vendors', 'security', 'system')),
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  title text NOT NULL,
  body text NOT NULL,
  action_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  read_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_read_created
  ON public.admin_notifications (is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_category_read
  ON public.admin_notifications (category, is_read);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view admin notifications" ON public.admin_notifications;
CREATE POLICY "Admins can view admin notifications"
  ON public.admin_notifications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- Internal-only dispatch RPC (triggers & service_role only)
CREATE OR REPLACE FUNCTION public.dispatch_admin_notification(
  p_event_key text,
  p_category text,
  p_severity text,
  p_title text,
  p_body text,
  p_action_url text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.admin_notifications (
    event_key,
    category,
    severity,
    title,
    body,
    action_url,
    metadata
  )
  VALUES (
    p_event_key,
    p_category,
    COALESCE(NULLIF(p_severity, ''), 'info'),
    p_title,
    p_body,
    NULLIF(TRIM(p_action_url), ''),
    COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_admin_notification(text, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_admin_notification_read(p_notification_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE public.admin_notifications
  SET is_read = true,
      read_at = COALESCE(read_at, NOW()),
      read_by = COALESCE(read_by, v_caller_id)
  WHERE id = p_notification_id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_admin_notification_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_admin_notification_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_admin_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_count integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE public.admin_notifications
  SET is_read = true,
      read_at = COALESCE(read_at, NOW()),
      read_by = COALESCE(read_by, v_caller_id)
  WHERE is_read = false;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_admin_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_admin_notifications_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_admin_category_notifications_read(p_category text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_count integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE public.admin_notifications
  SET is_read = true,
      read_at = COALESCE(read_at, NOW()),
      read_by = COALESCE(read_by, v_caller_id)
  WHERE category = p_category
    AND is_read = false;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_admin_category_notifications_read(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_admin_category_notifications_read(text) TO authenticated;

-- Admin Event Triggers (non-blocking)
CREATE OR REPLACE FUNCTION public.notify_admin_on_ticket_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public.dispatch_admin_notification(
      'support_ticket_created',
      'support',
      'warning',
      'New support ticket: ' || NEW.subject,
      'From ' || COALESCE(NEW.email, 'vendor') || ' (' || NEW.category || ')',
      '/admin?tab=support&ticket=' || NEW.id::text,
      jsonb_build_object('ticket_id', NEW.id, 'email', NEW.email, 'category', NEW.category)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_ticket_created ON public.support_tickets;
CREATE TRIGGER trg_notify_admin_on_ticket_created
  AFTER INSERT ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_ticket_created();

CREATE OR REPLACE FUNCTION public.notify_admin_on_vendor_ticket_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prior_count integer;
  v_ticket record;
BEGIN
  IF NEW.sender_role = 'vendor' THEN
    BEGIN
      SELECT COUNT(*) INTO v_prior_count
      FROM public.ticket_messages tm
      WHERE tm.ticket_id = NEW.ticket_id
        AND tm.id <> NEW.id;

      IF v_prior_count >= 1 THEN
        SELECT id, subject, email
        INTO v_ticket
        FROM public.support_tickets
        WHERE id = NEW.ticket_id;

        IF FOUND THEN
          PERFORM public.dispatch_admin_notification(
            'support_ticket_vendor_reply',
            'support',
            'info',
            'Vendor replied on: ' || v_ticket.subject,
            COALESCE(v_ticket.email, 'Vendor') || ' posted a follow-up message.',
            '/admin?tab=support&ticket=' || NEW.ticket_id::text,
            jsonb_build_object('ticket_id', NEW.ticket_id, 'message_id', NEW.id)
          );
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_vendor_ticket_reply ON public.ticket_messages;
CREATE TRIGGER trg_notify_admin_on_vendor_ticket_reply
  AFTER INSERT ON public.ticket_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_vendor_ticket_reply();

CREATE OR REPLACE FUNCTION public.notify_admin_on_vendor_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public.dispatch_admin_notification(
      'new_vendor_signup',
      'vendors',
      'info',
      'New vendor registered',
      COALESCE(NEW.email, 'A new vendor') || ' created a Venda account.',
      '/admin?tab=vendors',
      jsonb_build_object('user_id', NEW.id, 'email', NEW.email)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_vendor_signup ON public.profiles;
CREATE TRIGGER trg_notify_admin_on_vendor_signup
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_vendor_signup();

-- Safely add admin_notifications to supabase_realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'admin_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
  END IF;
END;
$$;

-- ============================================================================
-- PART B: PAYSTACK PRO SUBSCRIPTIONS & IDEMPOTENT LEDGER
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pro_billing_cycle text CHECK (pro_billing_cycle IN ('monthly', 'annual', 'one_time_pass')),
  ADD COLUMN IF NOT EXISTS pro_subscription_status text NOT NULL DEFAULT 'inactive' CHECK (pro_subscription_status IN ('inactive', 'active', 'non_renewing', 'attention', 'cancelled', 'expired')),
  ADD COLUMN IF NOT EXISTS pro_current_period_end timestamptz,
  ADD COLUMN IF NOT EXISTS paystack_customer_code text,
  ADD COLUMN IF NOT EXISTS paystack_subscription_code text,
  ADD COLUMN IF NOT EXISTS paystack_email_token text,
  ADD COLUMN IF NOT EXISTS paystack_plan_code text;

-- Protect privileged profile & Paystack subscription columns from non-admin client writes
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service boolean := (auth.role() = 'service_role');
  v_is_admin boolean := false;
BEGIN
  IF v_is_service OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  ) INTO v_is_admin;

  IF v_is_admin THEN
    RETURN NEW;
  END IF;

  IF (NEW.role IS DISTINCT FROM OLD.role)
    OR (NEW.plan_tier IS DISTINCT FROM OLD.plan_tier)
    OR (NEW.invoices_created IS DISTINCT FROM OLD.invoices_created)
    OR (NEW.pro_billing_cycle IS DISTINCT FROM OLD.pro_billing_cycle)
    OR (NEW.pro_subscription_status IS DISTINCT FROM OLD.pro_subscription_status)
    OR (NEW.pro_current_period_end IS DISTINCT FROM OLD.pro_current_period_end)
    OR (NEW.paystack_customer_code IS DISTINCT FROM OLD.paystack_customer_code)
    OR (NEW.paystack_subscription_code IS DISTINCT FROM OLD.paystack_subscription_code)
    OR (NEW.paystack_email_token IS DISTINCT FROM OLD.paystack_email_token)
    OR (NEW.paystack_plan_code IS DISTINCT FROM OLD.paystack_plan_code)
  THEN
    RAISE EXCEPTION 'Permission denied: privileged profile or subscription columns cannot be modified directly';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Extend public.app_settings with Paystack pricing & plan codes
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS pro_monthly_price_ngn integer NOT NULL DEFAULT 2400,
  ADD COLUMN IF NOT EXISTS pro_annual_price_ngn integer NOT NULL DEFAULT 24000,
  ADD COLUMN IF NOT EXISTS pro_one_time_pass_price_ngn integer NOT NULL DEFAULT 2400,
  ADD COLUMN IF NOT EXISTS paystack_monthly_plan_code text,
  ADD COLUMN IF NOT EXISTS paystack_annual_plan_code text;

-- Subscription payments ledger
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paystack_reference text UNIQUE,
  paystack_event_id text,
  event_type text NOT NULL,
  plan_code text,
  billing_cycle text,
  amount_kobo integer NOT NULL,
  currency text NOT NULL DEFAULT 'NGN',
  channel text,
  status text NOT NULL,
  period_start timestamptz,
  period_end timestamptz,
  raw_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_user_created
  ON public.subscription_payments (user_id, created_at DESC);

ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Vendors can view own subscription payments" ON public.subscription_payments;
CREATE POLICY "Vendors can view own subscription payments"
  ON public.subscription_payments
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can view all subscription payments" ON public.subscription_payments;
CREATE POLICY "Admins can view all subscription payments"
  ON public.subscription_payments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- Webhook idempotency table (service_role only)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  event_key text PRIMARY KEY,
  event_type text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Service-role-only RPCs for Paystack Edge Functions
CREATE OR REPLACE FUNCTION public.process_verified_pro_upgrade(
  p_user_id uuid,
  p_paystack_reference text,
  p_paystack_event_id text,
  p_event_type text,
  p_billing_cycle text,
  p_plan_code text,
  p_amount_kobo integer,
  p_currency text,
  p_channel text,
  p_customer_code text,
  p_subscription_code text,
  p_email_token text,
  p_raw_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_profile record;
  v_inserted_id uuid;
  v_period_start timestamptz;
  v_period_end timestamptz;
  v_is_renewal boolean;
  v_next_status text;
  v_notif_event text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Forbidden: service_role required';
  END IF;

  SELECT *
  INTO v_existing_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user_id %', p_user_id;
  END IF;

  v_period_start := GREATEST(COALESCE(v_existing_profile.pro_current_period_end, NOW()), NOW());

  IF p_billing_cycle = 'annual' THEN
    v_period_end := v_period_start + INTERVAL '365 days';
  ELSE
    v_period_end := v_period_start + INTERVAL '30 days';
  END IF;

  INSERT INTO public.subscription_payments (
    user_id,
    paystack_reference,
    paystack_event_id,
    event_type,
    plan_code,
    billing_cycle,
    amount_kobo,
    currency,
    channel,
    status,
    period_start,
    period_end,
    raw_metadata
  )
  VALUES (
    p_user_id,
    NULLIF(TRIM(p_paystack_reference), ''),
    NULLIF(TRIM(p_paystack_event_id), ''),
    p_event_type,
    NULLIF(TRIM(p_plan_code), ''),
    p_billing_cycle,
    p_amount_kobo,
    COALESCE(NULLIF(TRIM(p_currency), ''), 'NGN'),
    NULLIF(TRIM(p_channel), ''),
    'success',
    v_period_start,
    v_period_end,
    COALESCE(p_raw_metadata, '{}'::jsonb)
  )
  ON CONFLICT (paystack_reference) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NULL THEN
    RETURN jsonb_build_object('status', 'already_processed', 'reference', p_paystack_reference);
  END IF;

  v_is_renewal := (v_existing_profile.plan_tier = 'pro' AND v_existing_profile.pro_subscription_status = 'active');
  v_next_status := CASE WHEN p_billing_cycle = 'one_time_pass' THEN 'non_renewing' ELSE 'active' END;

  UPDATE public.profiles
  SET plan_tier = 'pro',
      pro_billing_cycle = p_billing_cycle,
      pro_subscription_status = v_next_status,
      pro_current_period_end = v_period_end,
      paystack_customer_code = COALESCE(NULLIF(TRIM(p_customer_code), ''), paystack_customer_code),
      paystack_subscription_code = COALESCE(NULLIF(TRIM(p_subscription_code), ''), paystack_subscription_code),
      paystack_email_token = COALESCE(NULLIF(TRIM(p_email_token), ''), paystack_email_token),
      paystack_plan_code = COALESCE(NULLIF(TRIM(p_plan_code), ''), paystack_plan_code)
  WHERE id = p_user_id;

  v_notif_event := CASE WHEN v_is_renewal THEN 'pro_renewed' ELSE 'pro_activated' END;

  PERFORM public.dispatch_user_notification(
    p_user_id,
    v_notif_event,
    jsonb_build_object('billing_cycle', p_billing_cycle),
    '/settings'
  );

  PERFORM public.dispatch_admin_notification(
    v_notif_event,
    'billing',
    'info',
    CASE WHEN v_is_renewal THEN 'Pro subscription renewed' ELSE 'New Pro subscription activated' END,
    COALESCE(v_existing_profile.business_name, v_existing_profile.email) || ' (' || p_billing_cycle || ', NGN ' || (p_amount_kobo / 100)::text || ')',
    '/admin?tab=billing',
    jsonb_build_object('user_id', p_user_id, 'reference', p_paystack_reference, 'amount_kobo', p_amount_kobo)
  );

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_user_id,
    v_notif_event,
    'subscription_payments',
    v_inserted_id::text,
    jsonb_build_object(
      'reference', p_paystack_reference,
      'billing_cycle', p_billing_cycle,
      'amount_kobo', p_amount_kobo,
      'period_end', v_period_end
    )
  );

  RETURN jsonb_build_object(
    'status', 'upgraded',
    'payment_id', v_inserted_id,
    'period_end', v_period_end
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_verified_pro_upgrade(uuid, text, text, text, text, text, integer, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_paystack_subscription_state(
  p_user_id uuid,
  p_subscription_code text,
  p_next_status text,
  p_event_type text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_should_downgrade boolean;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Forbidden: service_role required';
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  ELSIF p_subscription_code IS NOT NULL THEN
    SELECT * INTO v_profile FROM public.profiles WHERE paystack_subscription_code = p_subscription_code FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_should_downgrade := (
    p_next_status IN ('cancelled', 'expired')
    AND (v_profile.pro_current_period_end IS NULL OR v_profile.pro_current_period_end <= NOW())
  );

  UPDATE public.profiles
  SET pro_subscription_status = p_next_status,
      plan_tier = CASE WHEN v_should_downgrade THEN 'free' ELSE plan_tier END
  WHERE id = v_profile.id;

  IF p_next_status = 'attention' THEN
    PERFORM public.dispatch_user_notification(
      v_profile.id,
      'pro_payment_failed',
      '{}'::jsonb,
      '/settings'
    );
    PERFORM public.dispatch_admin_notification(
      'pro_payment_failed',
      'billing',
      'warning',
      'Pro renewal payment failed',
      COALESCE(v_profile.business_name, v_profile.email) || ' had a failed Paystack renewal (' || p_event_type || ').',
      '/admin?tab=billing',
      jsonb_build_object('user_id', v_profile.id, 'subscription_code', p_subscription_code)
    );
  ELSIF p_next_status IN ('non_renewing', 'cancelled', 'expired') THEN
    PERFORM public.dispatch_admin_notification(
      'pro_subscription_state_changed',
      'billing',
      'info',
      'Pro subscription ' || p_next_status,
      COALESCE(v_profile.business_name, v_profile.email) || ' moved to ' || p_next_status || '.',
      '/admin?tab=billing',
      jsonb_build_object('user_id', v_profile.id, 'event_type', p_event_type)
    );
  END IF;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_profile.id,
    'pro_subscription_' || p_next_status,
    'profiles',
    v_profile.id::text,
    jsonb_build_object('event_type', p_event_type, 'downgraded', v_should_downgrade)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_paystack_subscription_state(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.downgrade_expired_pro_accounts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Forbidden: service_role required';
  END IF;

  UPDATE public.profiles
  SET plan_tier = 'free',
      pro_subscription_status = 'expired'
  WHERE plan_tier = 'pro'
    AND pro_current_period_end IS NOT NULL
    AND pro_current_period_end < NOW()
    AND pro_subscription_status IN ('non_renewing', 'expired', 'cancelled', 'inactive');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.downgrade_expired_pro_accounts() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
