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
        JSON.stringify({ error: 'Paystack billing is not yet configured.' }),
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

    const body = (await req.json().catch(() => ({}))) as {
      action?: 'manage_link' | 'cancel'
    }
    const action = body.action ?? 'manage_link'

    const adminClient = createClient(supabaseUrl, serviceRoleKey)
    const { data: profile, error: profErr } = await adminClient
      .from('profiles')
      .select('paystack_subscription_code, paystack_email_token')
      .eq('id', user.id)
      .maybeSingle()

    if (profErr || !profile?.paystack_subscription_code) {
      return new Response(
        JSON.stringify({
          error: 'No active auto-renewing Paystack subscription was found for this account.',
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const subCode = profile.paystack_subscription_code as string
    const emailToken = (profile.paystack_email_token as string | null) ?? ''

    if (action === 'manage_link') {
      const linkRes = await fetch(
        `https://api.paystack.co/subscription/${encodeURIComponent(subCode)}/manage/link`,
        {
          headers: { Authorization: `Bearer ${paystackSecret}` },
        }
      )
      const linkData = await linkRes.json()
      if (!linkRes.ok || !linkData?.status) {
        return new Response(
          JSON.stringify({
            error: linkData?.message || 'Unable to generate Paystack manage link.',
          }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(JSON.stringify({ link: linkData.data.link }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Cancel auto-renew at period end
    if (!emailToken) {
      return new Response(
        JSON.stringify({
          error: 'Missing Paystack subscription token. Use Manage Card / Billing link instead.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const disableRes = await fetch('https://api.paystack.co/subscription/disable', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: subCode, token: emailToken }),
    })
    const disableData = await disableRes.json()
    if (!disableRes.ok || !disableData?.status) {
      return new Response(
        JSON.stringify({
          error: disableData?.message || 'Failed to cancel auto-renew on Paystack.',
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    await adminClient.rpc('apply_paystack_subscription_state', {
      p_user_id: user.id,
      p_subscription_code: subCode,
      p_next_status: 'non_renewing',
      p_event_type: 'subscription.disable_requested',
    })

    return new Response(
      JSON.stringify({ ok: true, status: 'non_renewing' }),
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
