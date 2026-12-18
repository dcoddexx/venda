import { createClient } from 'npm:@supabase/supabase-js@2'

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function hmacSha512Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function verifyPaystackSignature(
  req: Request,
  rawBody: string
): Promise<boolean> {
  const paystackSigHeader = req.headers.get('paystack-signature')
  const webhookSecret = Deno.env.get('PAYSTACK_WEBHOOK_SECRET')

  if (paystackSigHeader && webhookSecret) {
    // Parse t=<unix>,v1=<key_id>:<hex_sig> (multiple v1 entries possible)
    const parts = paystackSigHeader.split(',').map((p) => p.trim())
    const tPart = parts.find((p) => p.startsWith('t='))
    const v1Parts = parts.filter((p) => p.startsWith('v1='))

    if (tPart && v1Parts.length > 0) {
      const timestamp = Number(tPart.slice(2))
      const nowUnix = Math.floor(Date.now() / 1000)
      if (Number.isFinite(timestamp) && Math.abs(nowUnix - timestamp) <= 300) {
        const expected = await hmacSha512Hex(webhookSecret, `${timestamp}.${rawBody}`)
        for (const v1 of v1Parts) {
          const val = v1.slice(3)
          const colonIdx = val.indexOf(':')
          const hexSig = colonIdx >= 0 ? val.slice(colonIdx + 1) : val
          if (constantTimeEqual(expected, hexSig.toLowerCase())) {
            return true
          }
        }
      }
    }
  }

  const xSigHeader = req.headers.get('x-paystack-signature')
  const secretKey = Deno.env.get('PAYSTACK_SECRET_KEY')
  if (xSigHeader && secretKey) {
    const expected = await hmacSha512Hex(secretKey, rawBody)
    if (constantTimeEqual(expected, xSigHeader.toLowerCase())) {
      return true
    }
  }

  return false
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const rawBody = await req.text()
  const isValid = await verifyPaystackSignature(req, rawBody)
  if (!isValid) {
    return new Response('Invalid signature', { status: 401 })
  }

  const event = JSON.parse(rawBody) as {
    event: string
    data: Record<string, unknown>
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const data = event.data ?? {}
  const eventKey = `${event.event}:${String(
    data.reference ?? data.id ?? data.subscription_code ?? crypto.randomUUID()
  )}`

  const { error: idempErr } = await adminClient
    .from('webhook_events')
    .insert({ event_key: eventKey, event_type: event.event })

  if (idempErr) {
    // Duplicate webhook event already processed
    return new Response(JSON.stringify({ received: true, duplicate: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const customer = (data.customer ?? {}) as Record<string, unknown>
  const planObj = (data.plan ?? data.plan_object ?? {}) as Record<string, unknown>
  const subObj = (data.subscription ?? {}) as Record<string, unknown>
  const meta = (data.metadata ?? {}) as Record<string, unknown>

  const resolveUserId = async (): Promise<string | null> => {
    if (typeof meta.user_id === 'string' && meta.user_id) return meta.user_id
    if (typeof customer.email === 'string' && customer.email) {
      const { data: prof } = await adminClient
        .from('profiles')
        .select('id')
        .eq('email', customer.email)
        .maybeSingle()
      if (prof?.id) return prof.id as string
    }
    return null
  }

  const sendAlertEmailNonBlocking = async (alertPayload: {
    event_key: string
    title: string
    body: string
    category: string
    severity: string
    action_url: string
  }) => {
    try {
      const internalSecret = Deno.env.get('INTERNAL_ALERT_SECRET') ?? ''
      await fetch(`${supabaseUrl}/functions/v1/send-admin-alert-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serviceRoleKey}`,
          ...(internalSecret ? { 'x-internal-alert-secret': internalSecret } : {}),
        },
        body: JSON.stringify(alertPayload),
      })
    } catch {
      // Never block Paystack webhook 200 response on email errors
    }
  }

  if (event.event === 'charge.success') {
    const userId = await resolveUserId()
    if (userId) {
      const billingCycle =
        (meta.billing_cycle as string | undefined) ||
        (planObj.interval === 'annually' ? 'annual' : 'monthly')

      await adminClient.rpc('process_verified_pro_upgrade', {
        p_user_id: userId,
        p_paystack_reference: String(data.reference ?? eventKey),
        p_paystack_event_id: String(data.id ?? eventKey),
        p_event_type: event.event,
        p_billing_cycle: billingCycle,
        p_plan_code: (planObj.plan_code as string | null) ?? null,
        p_amount_kobo: Number(data.amount ?? 0),
        p_currency: String(data.currency ?? 'NGN'),
        p_channel: String(data.channel ?? 'paystack'),
        p_customer_code: (customer.customer_code as string | null) ?? null,
        p_subscription_code:
          (subObj.subscription_code as string | null) ??
          (data.subscription_code as string | null) ??
          null,
        p_email_token:
          (subObj.email_token as string | null) ??
          (data.email_token as string | null) ??
          null,
        p_raw_metadata: meta,
      })

      await sendAlertEmailNonBlocking({
        event_key: 'pro_activated',
        title: 'Pro subscription payment received',
        body: `Account ${String(customer.email ?? userId)} completed a ${billingCycle} Paystack payment (NGN ${Number(data.amount ?? 0) / 100}).`,
        category: 'billing',
        severity: 'info',
        action_url: '/admin?tab=billing',
      })
    }
  } else if (event.event === 'subscription.create') {
    const userId = await resolveUserId()
    const subCode = (data.subscription_code as string | null) ?? null
    const emailToken = (data.email_token as string | null) ?? null
    if (userId && subCode) {
      await adminClient
        .from('profiles')
        .update({
          paystack_subscription_code: subCode,
          paystack_email_token: emailToken,
          paystack_customer_code: (customer.customer_code as string | null) ?? null,
          paystack_plan_code: (planObj.plan_code as string | null) ?? null,
        })
        .eq('id', userId)
    }
  } else if (event.event === 'invoice.payment_failed') {
    const userId = await resolveUserId()
    await adminClient.rpc('apply_paystack_subscription_state', {
      p_user_id: userId,
      p_subscription_code: (subObj.subscription_code as string | null) ?? null,
      p_next_status: 'attention',
      p_event_type: event.event,
    })

    await sendAlertEmailNonBlocking({
      event_key: 'pro_payment_failed',
      title: 'Pro renewal payment failed',
      body: `Paystack renewal failed for ${String(customer.email ?? userId ?? 'vendor')}.`,
      category: 'billing',
      severity: 'warning',
      action_url: '/admin?tab=billing',
    })
  } else if (event.event === 'subscription.not_renew') {
    const userId = await resolveUserId()
    await adminClient.rpc('apply_paystack_subscription_state', {
      p_user_id: userId,
      p_subscription_code: (data.subscription_code as string | null) ?? null,
      p_next_status: 'non_renewing',
      p_event_type: event.event,
    })
  } else if (event.event === 'subscription.disable') {
    const userId = await resolveUserId()
    await adminClient.rpc('apply_paystack_subscription_state', {
      p_user_id: userId,
      p_subscription_code: (data.subscription_code as string | null) ?? null,
      p_next_status: 'cancelled',
      p_event_type: event.event,
    })
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
