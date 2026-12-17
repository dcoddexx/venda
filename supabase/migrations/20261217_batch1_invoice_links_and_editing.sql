-- Batch 1: Permanent Invoice Links, Safe Unpaid-Only Editing & Revision Safeguard
-- Idempotent migration: safe to re-run in Supabase SQL Editor.

-- 1. Add revision tracking columns to public.invoices
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT NOW();

-- 2. Harden public.get_public_invoice(p_short_code text)
-- Normalizes short_code with LOWER(TRIM(...)), returns NULL when not found,
-- includes revision and last_edited_at, and grants EXECUTE to anon & authenticated.
DROP FUNCTION IF EXISTS public.get_public_invoice(text);

CREATE OR REPLACE FUNCTION public.get_public_invoice(p_short_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice record;
  v_seller jsonb;
  v_items jsonb;
  v_proofs jsonb;
  v_is_expired boolean;
BEGIN
  IF p_short_code IS NULL OR TRIM(p_short_code) = '' THEN
    RETURN NULL;
  END IF;

  SELECT i.*
  INTO v_invoice
  FROM public.invoices i
  WHERE LOWER(TRIM(i.short_code)) = LOWER(TRIM(p_short_code))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'business_name', p.business_name,
    'whatsapp_number', p.whatsapp_number,
    'bank_name', p.bank_name,
    'account_number', p.account_number,
    'account_name', p.account_name,
    'logo_url', p.logo_url,
    'is_online', COALESCE(p.is_online, false)
  )
  INTO v_seller
  FROM public.profiles p
  WHERE p.id = v_invoice.seller_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ii.id,
        'description', ii.description,
        'quantity', ii.quantity,
        'unit_price', ii.unit_price,
        'line_total', ii.line_total
      )
      ORDER BY ii.id
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.invoice_items ii
  WHERE ii.invoice_id = v_invoice.id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', pp.id,
        'sender_name', pp.sender_name,
        'receipt_url', pp.receipt_url,
        'submitted_at', pp.submitted_at,
        'verified_at', pp.verified_at
      )
      ORDER BY pp.submitted_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_proofs
  FROM public.payment_proofs pp
  WHERE pp.invoice_id = v_invoice.id;

  v_is_expired := (
    v_invoice.expires_at IS NOT NULL
    AND v_invoice.expires_at < NOW()
    AND v_invoice.status = 'unpaid'
  );

  RETURN jsonb_build_object(
    'id', v_invoice.id,
    'short_code', v_invoice.short_code,
    'customer_name', v_invoice.customer_name,
    'customer_phone', v_invoice.customer_phone,
    'subtotal', v_invoice.subtotal,
    'delivery_fee', v_invoice.delivery_fee,
    'discount_amount', v_invoice.discount_amount,
    'vat_applied', v_invoice.vat_applied,
    'vat_rate_snapshot', v_invoice.vat_rate_snapshot,
    'vat_amount', v_invoice.vat_amount,
    'total_amount', v_invoice.total_amount,
    'status', v_invoice.status,
    'notes', v_invoice.notes,
    'expires_at', v_invoice.expires_at,
    'created_at', v_invoice.created_at,
    'revision', COALESCE(v_invoice.revision, 1),
    'last_edited_at', v_invoice.last_edited_at,
    'is_expired', v_is_expired,
    'seller', COALESCE(v_seller, '{}'::jsonb),
    'items', v_items,
    'payment_proofs', v_proofs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_invoice(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_invoice(text) TO anon, authenticated;

-- 3. Trigger: enforce immutable short_code & unpaid-only invoice editing
CREATE OR REPLACE FUNCTION public.guard_invoice_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_details_changed boolean;
  v_has_proofs boolean;
BEGIN
  IF NEW.short_code IS DISTINCT FROM OLD.short_code THEN
    RAISE EXCEPTION 'Invoice short_code is immutable and cannot be changed';
  END IF;

  v_details_changed :=
    (NEW.customer_name IS DISTINCT FROM OLD.customer_name) OR
    (NEW.customer_phone IS DISTINCT FROM OLD.customer_phone) OR
    (NEW.subtotal IS DISTINCT FROM OLD.subtotal) OR
    (NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee) OR
    (NEW.discount_amount IS DISTINCT FROM OLD.discount_amount) OR
    (NEW.vat_applied IS DISTINCT FROM OLD.vat_applied) OR
    (NEW.vat_rate_snapshot IS DISTINCT FROM OLD.vat_rate_snapshot) OR
    (NEW.vat_amount IS DISTINCT FROM OLD.vat_amount) OR
    (NEW.total_amount IS DISTINCT FROM OLD.total_amount) OR
    (NEW.notes IS DISTINCT FROM OLD.notes) OR
    (NEW.expires_at IS DISTINCT FROM OLD.expires_at);

  IF v_details_changed THEN
    IF OLD.status <> 'unpaid' THEN
      RAISE EXCEPTION 'Only unpaid invoices can be edited';
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.payment_proofs pp WHERE pp.invoice_id = OLD.id
    ) INTO v_has_proofs;

    IF v_has_proofs THEN
      RAISE EXCEPTION 'Cannot edit an invoice after a payment receipt has been uploaded';
    END IF;

    NEW.revision := COALESCE(OLD.revision, 1) + 1;
    NEW.last_edited_at := NOW();
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_edit ON public.invoices;
CREATE TRIGGER trg_guard_invoice_edit
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_invoice_edit();

-- 4. Guard invoice_items modifications when parent invoice is not unpaid or has proofs
CREATE OR REPLACE FUNCTION public.guard_invoice_items_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice_id uuid;
  v_status text;
  v_has_proofs boolean;
BEGIN
  v_invoice_id := COALESCE(NEW.invoice_id, OLD.invoice_id);

  SELECT status INTO v_status
  FROM public.invoices
  WHERE id = v_invoice_id;

  IF v_status IS NOT NULL AND v_status <> 'unpaid' THEN
    RAISE EXCEPTION 'Cannot modify items on an invoice that is no longer unpaid';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.payment_proofs pp WHERE pp.invoice_id = v_invoice_id
  ) INTO v_has_proofs;

  IF v_has_proofs THEN
    RAISE EXCEPTION 'Cannot modify items after a payment receipt has been uploaded';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_items_edit ON public.invoice_items;
CREATE TRIGGER trg_guard_invoice_items_edit
  BEFORE UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_invoice_items_edit();

-- 5. Harden submit_payment_proof with optional p_expected_revision safeguard
DROP FUNCTION IF EXISTS public.submit_payment_proof(text, text, text);
DROP FUNCTION IF EXISTS public.submit_payment_proof(text, text, text, integer);

CREATE OR REPLACE FUNCTION public.submit_payment_proof(
  p_short_code text,
  p_sender_name text,
  p_receipt_url text,
  p_expected_revision integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice record;
  v_proof_id uuid;
BEGIN
  IF p_short_code IS NULL OR TRIM(p_short_code) = '' THEN
    RAISE EXCEPTION 'Invalid invoice code';
  END IF;

  IF p_sender_name IS NULL OR TRIM(p_sender_name) = '' THEN
    RAISE EXCEPTION 'Sender name is required';
  END IF;

  IF p_receipt_url IS NULL OR TRIM(p_receipt_url) = '' THEN
    RAISE EXCEPTION 'Receipt URL is required';
  END IF;

  SELECT *
  INTO v_invoice
  FROM public.invoices i
  WHERE LOWER(TRIM(i.short_code)) = LOWER(TRIM(p_short_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  IF v_invoice.status <> 'unpaid' THEN
    RAISE EXCEPTION 'This invoice is no longer accepting payment receipts';
  END IF;

  IF v_invoice.expires_at IS NOT NULL AND v_invoice.expires_at < NOW() THEN
    RAISE EXCEPTION 'This invoice link has expired';
  END IF;

  IF p_expected_revision IS NOT NULL AND COALESCE(v_invoice.revision, 1) <> p_expected_revision THEN
    RAISE EXCEPTION 'This invoice was updated by the seller. Please refresh the page to confirm the new total before uploading your receipt.';
  END IF;

  INSERT INTO public.payment_proofs (invoice_id, sender_name, receipt_url)
  VALUES (v_invoice.id, TRIM(p_sender_name), TRIM(p_receipt_url))
  RETURNING id INTO v_proof_id;

  UPDATE public.invoices
  SET status = 'receipt_uploaded',
      updated_at = NOW()
  WHERE id = v_invoice.id;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    NULL,
    'payment_proof_uploaded',
    'invoice',
    v_invoice.id,
    jsonb_build_object(
      'short_code', v_invoice.short_code,
      'sender_name', TRIM(p_sender_name),
      'proof_id', v_proof_id
    )
  );

  RETURN jsonb_build_object(
    'proof_id', v_proof_id,
    'invoice_id', v_invoice.id,
    'status', 'receipt_uploaded'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_payment_proof(text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_payment_proof(text, text, text, integer) TO anon, authenticated;
