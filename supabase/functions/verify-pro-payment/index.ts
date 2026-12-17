import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY')
    if (!paystackSecret) {
      return new Response(
        JSON.stringify({ error: 'Paystack is not configured on this environment.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const authHeader = req.headers.get('Authorization') ?? ''

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser()

    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const url = new URL(req.url)
    const body = await req.json().catch(() => ({}))
    const reference = (url.searchParams.get('reference') || body.reference || '').trim()

    if (!reference) {
      return new Response(JSON.stringify({ error: 'Missing Paystack reference' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      }
    )
    const verifyData = await verifyRes.json()
    const tx = verifyData?.data

    if (!verifyRes.ok || !verifyData?.status || tx?.status !== 'success') {
      return new Response(
        JSON.stringify({ error: tx?.gateway_response || 'Payment not verified as successful.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (tx.currency !== 'NGN') {
      return new Response(JSON.stringify({ error: 'Unexpected payment currency.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const meta = (tx.metadata ?? {}) as Record<string, unknown>
    if (meta.user_id && meta.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Payment does not belong to this account.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)
    const { data: settings } = await adminClient
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()

    const billingCycle =
      (meta.billing_cycle as string | undefined) ||
      (tx.plan_object?.interval === 'annually' ? 'annual' : 'monthly')

    const expectedKobo =
      billingCycle === 'annual'
        ? Number(settings?.pro_annual_price_ngn ?? 24000) * 100
        : billingCycle === 'one_time_pass'
          ? Number(settings?.pro_one_time_pass_price_ngn ?? 2400) * 100
          : Number(settings?.pro_monthly_price_ngn ?? 2400) * 100

    if (Number(tx.amount ?? 0) < expectedKobo) {
      return new Response(JSON.stringify({ error: 'Verified amount is less than plan price.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: rpcResult, error: rpcErr } = await adminClient.rpc(
      'process_verified_pro_upgrade',
      {
        p_user_id: user.id,
        p_paystack_reference: tx.reference,
        p_paystack_event_id: String(tx.id ?? tx.reference),
        p_event_type: 'transaction.verify',
        p_billing_cycle: billingCycle,
        p_plan_code: tx.plan_object?.plan_code ?? tx.plan ?? null,
        p_amount_kobo: Number(tx.amount),
        p_currency: tx.currency,
        p_channel: tx.channel ?? 'paystack',
        p_customer_code: tx.customer?.customer_code ?? null,
        p_subscription_code: tx.subscription?.subscription_code ?? null,
        p_email_token: tx.subscription?.email_token ?? null,
        p_raw_metadata: meta,
      }
    )

    if (rpcErr) {
      throw new Error(rpcErr.message)
    }

    return new Response(JSON.stringify({ ok: true, result: rpcResult }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to verify payment.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
