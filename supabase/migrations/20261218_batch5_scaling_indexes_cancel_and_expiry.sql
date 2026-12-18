-- Batch 5: Scaling Indexes, Safe Unpaid Invoice Cancel RPC & Automated Expiry
-- Idempotent migration: safe to re-run in Supabase SQL Editor.

-- ============================================================================
-- 1. SCALING INDEXES
-- ============================================================================

-- invoices: seller pagination, status filtering, and unpaid expiry sweeps
CREATE INDEX IF NOT EXISTS idx_invoices_seller_created
  ON public.invoices (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invoices_seller_status_created
  ON public.invoices (seller_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invoices_unpaid_expires_at
  ON public.invoices (status, expires_at)
  WHERE status = 'unpaid' AND expires_at IS NOT NULL;

-- Ensure case-insensitive short_code lookups remain fast
CREATE INDEX IF NOT EXISTS idx_invoices_short_code_lower
  ON public.invoices (LOWER(TRIM(short_code)));

-- invoice_items: fast line item joins
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id
  ON public.invoice_items (invoice_id);

-- payment_proofs: fast proof lookups ordered by submission time
CREATE INDEX IF NOT EXISTS idx_payment_proofs_invoice_submitted
  ON public.payment_proofs (invoice_id, submitted_at DESC);

-- user_notifications: fast unread count + recent inbox ordering
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_read_created
  ON public.user_notifications (user_id, is_read, created_at DESC);

-- system_logs: chronological audit feed & entity lookups
CREATE INDEX IF NOT EXISTS idx_system_logs_created_desc
  ON public.system_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_logs_entity
  ON public.system_logs (entity_type, entity_id);

-- admin_notifications: chronological feed
CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_desc
  ON public.admin_notifications (created_at DESC);

-- support_tickets: admin status filtering
CREATE INDEX IF NOT EXISTS idx_support_tickets_status_updated
  ON public.support_tickets (status, updated_at DESC);

-- ============================================================================
-- 2. SAFE UNPAID INVOICE CANCEL RPC
-- ============================================================================

DROP FUNCTION IF EXISTS public.cancel_invoice(uuid);

CREATE OR REPLACE FUNCTION public.cancel_invoice(p_invoice_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_invoice record;
  v_has_proofs boolean;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_invoice_id IS NULL THEN
    RAISE EXCEPTION 'Invoice ID is required';
  END IF;

  SELECT *
  INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND seller_id = v_caller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found or access denied';
  END IF;

  IF v_invoice.status <> 'unpaid' THEN
    RAISE EXCEPTION 'Only unpaid invoices can be cancelled';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.payment_proofs pp
    WHERE pp.invoice_id = v_invoice.id
  ) INTO v_has_proofs;

  IF v_has_proofs THEN
    RAISE EXCEPTION 'Cannot cancel an invoice after a payment receipt has been uploaded';
  END IF;

  UPDATE public.invoices
  SET status = 'cancelled',
      updated_at = NOW()
  WHERE id = v_invoice.id;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_caller_id,
    'invoice_cancelled',
    'invoice',
    v_invoice.id::text,
    jsonb_build_object(
      'short_code', v_invoice.short_code,
      'customer_name', v_invoice.customer_name,
      'total_amount', v_invoice.total_amount
    )
  );

  RETURN jsonb_build_object(
    'id', v_invoice.id,
    'short_code', v_invoice.short_code,
    'status', 'cancelled'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_invoice(uuid) TO authenticated;

-- ============================================================================
-- 3. AUTOMATED UNPAID INVOICE EXPIRY NOTIFICATIONS (IDEMPOTENT)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_expired_invoices()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inv record;
  v_processed integer := 0;
BEGIN
  -- Keep status as 'unpaid' (since 'expired' is not in invoices.status CHECK constraint)
  -- and notify sellers once per expired invoice, guarded by system_logs.
  FOR v_inv IN
    SELECT i.id, i.seller_id, i.short_code, i.customer_name, i.expires_at
    FROM public.invoices i
    WHERE i.status = 'unpaid'
      AND i.expires_at IS NOT NULL
      AND i.expires_at < NOW()
      AND NOT EXISTS (
        SELECT 1
        FROM public.system_logs sl
        WHERE sl.entity_type = 'invoice'
          AND sl.entity_id = i.id::text
          AND sl.action = 'invoice_expired'
      )
    ORDER BY i.expires_at ASC
    LIMIT 200
  LOOP
    INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
    VALUES (
      v_inv.seller_id,
      'invoice_expired',
      'invoice',
      v_inv.id::text,
      jsonb_build_object(
        'short_code', v_inv.short_code,
        'customer_name', COALESCE(v_inv.customer_name, 'Customer'),
        'expires_at', v_inv.expires_at
      )
    );

    BEGIN
      PERFORM public.dispatch_user_notification(
        v_inv.seller_id,
        'invoice_expired',
        jsonb_build_object(
          'short_code', v_inv.short_code,
          'customer_name', COALESCE(v_inv.customer_name, 'Customer')
        ),
        '/dashboard?invoice=' || v_inv.short_code
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    v_processed := v_processed + 1;
  END LOOP;

  RETURN v_processed;
END;
$$;

REVOKE ALL ON FUNCTION public.process_expired_invoices() FROM PUBLIC, anon, authenticated;

-- Safely schedule hourly expiry sweep if pg_cron is installed
DO $$
DECLARE
  v_job_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'venda-process-expired-invoices';
    IF v_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_job_id);
    END IF;
    PERFORM cron.schedule(
      'venda-process-expired-invoices',
      '0 * * * *',
      'SELECT public.process_expired_invoices();'
    );
  ELSE
    RAISE NOTICE 'pg_cron extension is not installed; skipping venda-process-expired-invoices schedule.';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Unable to schedule venda-process-expired-invoices: %', SQLERRM;
END;
$$;

NOTIFY pgrst, 'reload schema';
