import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type CheckoutMode = 'monthly_auto' | 'annual_auto' | 'monthly_pass_transfer'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY')
    if (!paystackSecret) {
      return new Response(
        JSON.stringify({
          error: 'Paystack billing is not yet configured on this environment.',
        }),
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

    const body = (await req.json().catch(() => ({}))) as { mode?: CheckoutMode }
    const mode = body.mode ?? 'monthly_auto'
    if (!['monthly_auto', 'annual_auto', 'monthly_pass_transfer'].includes(mode)) {
      return new Response(JSON.stringify({ error: 'Invalid checkout mode' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: allowed, error: rateErr } = await adminClient.rpc(
      'check_and_record_rate_limit',
      {
        p_bucket: 'create_pro_checkout',
        p_subject_key: user.id,
        p_max_hits: 10,
        p_window_seconds: 600,
      }
    )

    if (!rateErr && allowed === false) {
      return new Response(
        JSON.stringify({
          error: 'Too many checkout attempts. Please wait a few minutes and try again.',
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const [{ data: settings }, { data: profile }] = await Promise.all([
      adminClient.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      adminClient.from('profiles').select('email').eq('id', user.id).maybeSingle(),
    ])

    const monthlyPriceNgn = Number(settings?.pro_monthly_price_ngn ?? 2400)
    const annualPriceNgn = Number(settings?.pro_annual_price_ngn ?? 24000)
    const passPriceNgn = Number(settings?.pro_one_time_pass_price_ngn ?? 2400)

    const monthlyPlanCode =
      (settings?.paystack_monthly_plan_code as string | null) ||
      Deno.env.get('PAYSTACK_MONTHLY_PLAN_CODE') ||
      ''
    const annualPlanCode =
      (settings?.paystack_annual_plan_code as string | null) ||
      Deno.env.get('PAYSTACK_ANNUAL_PLAN_CODE') ||
      ''

    const appUrl = (
      Deno.env.get('APP_URL') ||
      req.headers.get('origin') ||
      'https://venda.vercel.app'
    ).replace(/\/+$/, '')

    const callbackUrl = `${appUrl}/settings?billing=verify`
    const customerEmail = profile?.email || user.email
    if (!customerEmail) {
      return new Response(JSON.stringify({ error: 'User email is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const payload: Record<string, unknown> = {
      email: customerEmail,
      currency: 'NGN',
      callback_url: callbackUrl,
    }

    if (mode === 'monthly_auto') {
      if (!monthlyPlanCode) {
        return new Response(
          JSON.stringify({
            error: 'Monthly Paystack plan code is not configured yet.',
          }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      payload.plan = monthlyPlanCode
      payload.amount = monthlyPriceNgn * 100
      payload.channels = ['card', 'bank']
      payload.metadata = {
        user_id: user.id,
        billing_cycle: 'monthly',
        mode,
      }
    } else if (mode === 'annual_auto') {
      if (!annualPlanCode) {
        return new Response(
          JSON.stringify({
            error: 'Annual Paystack plan code is not configured yet.',
          }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      payload.plan = annualPlanCode
      payload.amount = annualPriceNgn * 100
      payload.channels = ['card', 'bank']
      payload.metadata = {
        user_id: user.id,
        billing_cycle: 'annual',
        mode,
      }
    } else {
      payload.amount = passPriceNgn * 100
      payload.channels = ['card', 'bank', 'bank_transfer', 'ussd', 'qr']
      payload.metadata = {
        user_id: user.id,
        billing_cycle: 'one_time_pass',
        mode,
      }
    }

    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const paystackData = await paystackRes.json()
    if (!paystackRes.ok || !paystackData?.status) {
      return new Response(
        JSON.stringify({
          error: paystackData?.message || 'Failed to initialize Paystack checkout.',
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({
        authorization_url: paystackData.data.authorization_url,
        reference: paystackData.data.reference,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unexpected server error',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
