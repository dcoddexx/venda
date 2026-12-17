-- Batch 2: Real-Time User Notifications, Templates, Admin Broadcasts, Notices & Support Tickets
-- Idempotent migration: safe to re-run in Supabase SQL Editor.

-- 1. public.user_notifications
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  action_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
  ON public.user_notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_read
  ON public.user_notifications (user_id, is_read);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.user_notifications;
CREATE POLICY "Users can view own notifications"
  ON public.user_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 2. public.notification_templates
CREATE TABLE IF NOT EXISTS public.notification_templates (
  event_key text PRIMARY KEY,
  label text NOT NULL,
  title_template text NOT NULL,
  body_template text NOT NULL,
  default_title_template text NOT NULL,
  default_body_template text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view notification templates" ON public.notification_templates;
CREATE POLICY "Admins can view notification templates"
  ON public.notification_templates
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

INSERT INTO public.notification_templates (
  event_key,
  label,
  title_template,
  body_template,
  default_title_template,
  default_body_template,
  is_enabled
)
VALUES
  (
    'welcome_vendor',
    'Welcome Vendor',
    'Welcome to Venda',
    'Complete your store profile and bank details to start sharing Naira invoice links.',
    'Welcome to Venda',
    'Complete your store profile and bank details to start sharing Naira invoice links.',
    true
  ),
  (
    'receipt_uploaded',
    'Receipt Uploaded',
    'Receipt uploaded for #{{short_code}}',
    '{{customer_name}} uploaded a transfer receipt for #{{short_code}} ({{total_amount}}). Review and confirm payment.',
    'Receipt uploaded for #{{short_code}}',
    '{{customer_name}} uploaded a transfer receipt for #{{short_code}} ({{total_amount}}). Review and confirm payment.',
    true
  ),
  (
    'invoice_edited',
    'Invoice Edited',
    'Invoice #{{short_code}} updated (Rev {{revision}})',
    'Unpaid invoice #{{short_code}} was updated to {{total_amount}}. Your existing checkout link reflects the changes.',
    'Invoice #{{short_code}} updated (Rev {{revision}})',
    'Unpaid invoice #{{short_code}} was updated to {{total_amount}}. Your existing checkout link reflects the changes.',
    true
  ),
  (
    'invoice_paid',
    'Invoice Paid',
    'Payment confirmed for #{{short_code}}',
    'Order #{{short_code}} from {{customer_name}} ({{total_amount}}) has been marked as Paid.',
    'Payment confirmed for #{{short_code}}',
    'Order #{{short_code}} from {{customer_name}} ({{total_amount}}) has been marked as Paid.',
    true
  ),
  (
    'invoice_expired',
    'Invoice Expired',
    'Invoice #{{short_code}} expired',
    'Invoice #{{short_code}} for {{customer_name}} has expired. Create or extend a link if the buyer is still interested.',
    'Invoice #{{short_code}} expired',
    'Invoice #{{short_code}} for {{customer_name}} has expired. Create or extend a link if the buyer is still interested.',
    true
  ),
  (
    'bank_details_updated',
    'Bank Details Updated',
    'Payout bank details updated',
    'Your Venda payout bank account details were recently updated. Contact support immediately if you did not make this change.',
    'Payout bank details updated',
    'Your Venda payout bank account details were recently updated. Contact support immediately if you did not make this change.',
    true
  ),
  (
    'pro_activated',
    'Pro Plan Activated',
    'Welcome to Venda Pro',
    'Your Pro subscription is now active with unlimited invoice links.',
    'Welcome to Venda Pro',
    'Your Pro subscription is now active with unlimited invoice links.',
    true
  ),
  (
    'pro_renewed',
    'Pro Plan Renewed',
    'Venda Pro renewed',
    'Your Venda Pro subscription has renewed smoothly for another billing cycle.',
    'Venda Pro renewed',
    'Your Venda Pro subscription has renewed smoothly for another billing cycle.',
    true
  ),
  (
    'pro_payment_failed',
    'Pro Payment Failed',
    'Pro renewal payment failed',
    'We could not process your Venda Pro renewal. Update your payment method to keep unlimited invoices.',
    'Pro renewal payment failed',
    'We could not process your Venda Pro renewal. Update your payment method to keep unlimited invoices.',
    true
  ),
  (
    'pro_expiring_soon',
    'Pro Expiring Soon',
    'Venda Pro expiring soon',
    'Your Venda Pro access will end soon. Renew to continue creating unlimited order links.',
    'Venda Pro expiring soon',
    'Your Venda Pro access will end soon. Renew to continue creating unlimited order links.',
    true
  ),
  (
    'admin_broadcast',
    'Admin Broadcast',
    'Message from Venda Team',
    'You have a new update from the Venda team.',
    'Message from Venda Team',
    'You have a new update from the Venda team.',
    true
  ),
  (
    'support_reply',
    'Support Ticket Reply',
    'New reply on "{{ticket_subject}}"',
    'Venda Support replied to your ticket "{{ticket_subject}}". Tap to view the conversation.',
    'New reply on "{{ticket_subject}}"',
    'Venda Support replied to your ticket "{{ticket_subject}}". Tap to view the conversation.',
    true
  )
ON CONFLICT (event_key) DO NOTHING;

-- 3. Security-hardened notification RPCs
CREATE OR REPLACE FUNCTION public.dispatch_user_notification(
  p_user_id uuid,
  p_event_key text,
  p_context jsonb DEFAULT '{}'::jsonb,
  p_action_url text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tpl record;
  v_title text;
  v_body text;
  v_kv record;
  v_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_event_key IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT *
  INTO v_tpl
  FROM public.notification_templates
  WHERE event_key = p_event_key
  LIMIT 1;

  IF NOT FOUND OR v_tpl.is_enabled = false THEN
    RETURN NULL;
  END IF;

  v_title := v_tpl.title_template;
  v_body := v_tpl.body_template;

  FOR v_kv IN
    SELECT key, value
    FROM jsonb_each_text(COALESCE(p_context, '{}'::jsonb))
  LOOP
    v_title := REPLACE(v_title, '{{' || v_kv.key || '}}', COALESCE(v_kv.value, ''));
    v_body := REPLACE(v_body, '{{' || v_kv.key || '}}', COALESCE(v_kv.value, ''));
  END LOOP;

  INSERT INTO public.user_notifications (
    user_id,
    event_key,
    title,
    body,
    action_url,
    metadata
  )
  VALUES (
    p_user_id,
    p_event_key,
    v_title,
    v_body,
    NULLIF(TRIM(p_action_url), ''),
    COALESCE(p_context, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_user_notification(uuid, text, jsonb, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_user_notification_read(p_notification_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET is_read = true,
      read_at = COALESCE(read_at, NOW())
  WHERE id = p_notification_id
    AND user_id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.mark_user_notification_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_user_notification_read(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_all_user_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.user_notifications
  SET is_read = true,
      read_at = COALESCE(read_at, NOW())
  WHERE user_id = auth.uid()
    AND is_read = false;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_user_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_user_notifications_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_send_notification(
  p_target_mode text,
  p_target_user_id uuid,
  p_title text,
  p_body text,
  p_action_url text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_count integer := 0;
  v_clean_title text := TRIM(COALESCE(p_title, ''));
  v_clean_body text := TRIM(COALESCE(p_body, ''));
  v_clean_action text := NULLIF(TRIM(COALESCE(p_action_url, '')), '');
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF v_clean_title = '' OR v_clean_body = '' THEN
    RAISE EXCEPTION 'Notification title and body are required';
  END IF;

  IF p_target_mode NOT IN ('single', 'all', 'free', 'pro', 'unonboarded') THEN
    RAISE EXCEPTION 'Invalid target mode';
  END IF;

  IF p_target_mode = 'single' THEN
    IF p_target_user_id IS NULL THEN
      RAISE EXCEPTION 'Target user ID is required for single vendor mode';
    END IF;

    INSERT INTO public.user_notifications (user_id, event_key, title, body, action_url, metadata)
    SELECT
      p.id,
      'admin_broadcast',
      v_clean_title,
      v_clean_body,
      v_clean_action,
      jsonb_build_object('sent_by', v_caller_id, 'target_mode', p_target_mode)
    FROM public.profiles p
    WHERE p.id = p_target_user_id;
  ELSE
    INSERT INTO public.user_notifications (user_id, event_key, title, body, action_url, metadata)
    SELECT
      p.id,
      'admin_broadcast',
      v_clean_title,
      v_clean_body,
      v_clean_action,
      jsonb_build_object('sent_by', v_caller_id, 'target_mode', p_target_mode)
    FROM public.profiles p
    WHERE
      (p_target_mode = 'all')
      OR (p_target_mode = 'free' AND p.plan_tier = 'free')
      OR (p_target_mode = 'pro' AND p.plan_tier = 'pro')
      OR (p_target_mode = 'unonboarded' AND p.is_onboarded = false);
  END IF;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_caller_id,
    'admin_notification_sent',
    'user_notifications',
    COALESCE(p_target_user_id::text, p_target_mode),
    jsonb_build_object(
      'target_mode', p_target_mode,
      'recipient_count', v_count,
      'title', v_clean_title
    )
  );

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_send_notification(text, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_send_notification(text, uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_notification_template(
  p_event_key text,
  p_title_template text,
  p_body_template text,
  p_is_enabled boolean
)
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

  UPDATE public.notification_templates
  SET title_template = TRIM(p_title_template),
      body_template = TRIM(p_body_template),
      is_enabled = p_is_enabled,
      updated_at = NOW()
  WHERE event_key = p_event_key;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_caller_id,
    'notification_template_updated',
    'notification_templates',
    p_event_key,
    jsonb_build_object('is_enabled', p_is_enabled)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_save_notification_template(text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_save_notification_template(text, text, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reset_notification_template(p_event_key text)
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

  UPDATE public.notification_templates
  SET title_template = default_title_template,
      body_template = default_body_template,
      is_enabled = true,
      updated_at = NOW()
  WHERE event_key = p_event_key;

  INSERT INTO public.system_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_caller_id,
    'notification_template_reset',
    'notification_templates',
    p_event_key,
    '{}'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_notification_template(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reset_notification_template(text) TO authenticated;

-- 4. Event Triggers for Automatic Notifications
CREATE OR REPLACE FUNCTION public.notify_on_profile_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public.dispatch_user_notification(
      NEW.id,
      'welcome_vendor',
      '{}'::jsonb,
      '/onboarding'
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_profile_insert ON public.profiles;
CREATE TRIGGER trg_notify_on_profile_insert
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_profile_insert();

CREATE OR REPLACE FUNCTION public.notify_on_invoice_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_formatted_total text;
BEGIN
  BEGIN
    v_formatted_total := '₦' || TO_CHAR(COALESCE(NEW.total_amount, 0), 'FM999,999,990.00');

    IF NEW.status = 'receipt_uploaded' AND OLD.status IS DISTINCT FROM 'receipt_uploaded' THEN
      PERFORM public.dispatch_user_notification(
        NEW.seller_id,
        'receipt_uploaded',
        jsonb_build_object(
          'customer_name', COALESCE(NEW.customer_name, 'Customer'),
          'short_code', NEW.short_code,
          'total_amount', v_formatted_total
        ),
        '/dashboard?invoice=' || NEW.short_code
      );
    END IF;

    IF NEW.status = 'paid' AND OLD.status IS DISTINCT FROM 'paid' THEN
      PERFORM public.dispatch_user_notification(
        NEW.seller_id,
        'invoice_paid',
        jsonb_build_object(
          'customer_name', COALESCE(NEW.customer_name, 'Customer'),
          'short_code', NEW.short_code,
          'total_amount', v_formatted_total
        ),
        '/dashboard?invoice=' || NEW.short_code
      );
    END IF;

    IF COALESCE(NEW.revision, 1) > COALESCE(OLD.revision, 1) THEN
      PERFORM public.dispatch_user_notification(
        NEW.seller_id,
        'invoice_edited',
        jsonb_build_object(
          'short_code', NEW.short_code,
          'total_amount', v_formatted_total,
          'revision', COALESCE(NEW.revision, 1)::text
        ),
        '/dashboard?invoice=' || NEW.short_code
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_invoice_update ON public.invoices;
CREATE TRIGGER trg_notify_on_invoice_update
  AFTER UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_invoice_update();

-- 5. public.notices (Pinned Dashboard Announcements)
CREATE TABLE IF NOT EXISTS public.notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active notices" ON public.notices;
CREATE POLICY "Authenticated users read active notices"
  ON public.notices
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND (starts_at IS NULL OR starts_at <= NOW())
    AND (ends_at IS NULL OR ends_at >= NOW())
  );

DROP POLICY IF EXISTS "Admins manage all notices" ON public.notices;
CREATE POLICY "Admins manage all notices"
  ON public.notices
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 6. public.support_tickets & public.ticket_messages
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  subject text NOT NULL,
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'billing', 'invoice', 'payment_dispute', 'bug', 'account')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  invoice_short_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('vendor', 'admin')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_updated
  ON public.support_tickets (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created
  ON public.ticket_messages (ticket_id, created_at ASC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Vendors view own support tickets" ON public.support_tickets;
CREATE POLICY "Vendors view own support tickets"
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Vendors create own support tickets" ON public.support_tickets;
CREATE POLICY "Vendors create own support tickets"
  ON public.support_tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage all support tickets" ON public.support_tickets;
CREATE POLICY "Admins manage all support tickets"
  ON public.support_tickets
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Vendors view messages on own tickets" ON public.ticket_messages;
CREATE POLICY "Vendors view messages on own tickets"
  ON public.ticket_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_messages.ticket_id AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Vendors post vendor messages on own tickets" ON public.ticket_messages;
CREATE POLICY "Vendors post vendor messages on own tickets"
  ON public.ticket_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND sender_role = 'vendor'
    AND EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = ticket_messages.ticket_id AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins manage all ticket messages" ON public.ticket_messages;
CREATE POLICY "Admins manage all ticket messages"
  ON public.ticket_messages
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    sender_id = auth.uid()
    AND sender_role = 'admin'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

CREATE OR REPLACE FUNCTION public.notify_on_admin_ticket_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ticket record;
BEGIN
  IF NEW.sender_role = 'admin' THEN
    UPDATE public.support_tickets
    SET updated_at = NOW()
    WHERE id = NEW.ticket_id;

    BEGIN
      SELECT user_id, subject
      INTO v_ticket
      FROM public.support_tickets
      WHERE id = NEW.ticket_id;

      IF FOUND THEN
        PERFORM public.dispatch_user_notification(
          v_ticket.user_id,
          'support_reply',
          jsonb_build_object('ticket_subject', v_ticket.subject),
          '/support?ticket=' || NEW.ticket_id::text
        );
      END IF;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  ELSE
    UPDATE public.support_tickets
    SET updated_at = NOW()
    WHERE id = NEW.ticket_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_admin_ticket_reply ON public.ticket_messages;
CREATE TRIGGER trg_notify_on_admin_ticket_reply
  AFTER INSERT ON public.ticket_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_admin_ticket_reply();

-- 7. Safely add tables to supabase_realtime publication
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['user_notifications', 'notices', 'support_tickets', 'ticket_messages']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
    END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
