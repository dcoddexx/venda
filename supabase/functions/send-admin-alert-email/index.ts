import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-internal-alert-secret',
}

interface AlertPayload {
  event_key?: string
  title?: string
  body?: string
  category?: string
  severity?: string
  action_url?: string
  metadata?: Record<string, unknown>
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const internalSecret = Deno.env.get('INTERNAL_ALERT_SECRET') ?? ''

    const providedInternalSecret = req.headers.get('x-internal-alert-secret') ?? ''
    const authHeader = req.headers.get('Authorization') ?? ''

    let isAuthorized = false
    let isManualTest = false

    if (internalSecret && providedInternalSecret === internalSecret) {
      isAuthorized = true
    } else if (serviceRoleKey && authHeader === `Bearer ${serviceRoleKey}`) {
      isAuthorized = true
    } else if (authHeader) {
      const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      })
      const {
        data: { user },
      } = await userClient.auth.getUser()

      if (user) {
        const adminClient = createClient(supabaseUrl, serviceRoleKey)
        const { data: profile } = await adminClient
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle()

        if (profile?.role === 'admin') {
          isAuthorized = true
          isManualTest = true
        }
      }
    }

    if (!isAuthorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const resendKey = Deno.env.get('RESEND_API_KEY') ?? ''
    const adminEmail = Deno.env.get('ADMIN_ALERT_EMAIL') ?? ''
    const fromEmail =
      Deno.env.get('RESEND_FROM_EMAIL') || 'Venda Alerts <onboarding@resend.dev>'
    const appUrl = (
      Deno.env.get('APP_URL') || 'https://venda.vercel.app'
    ).replace(/\/+$/, '')

    if (!resendKey || !adminEmail) {
      return new Response(
        JSON.stringify({
          skipped: true,
          reason: 'Email alert secrets not configured (RESEND_API_KEY / ADMIN_ALERT_EMAIL)',
        }),
        {
          status: isManualTest ? 503 : 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    const payload = (await req.json().catch(() => ({}))) as AlertPayload
    const eventKey = payload.event_key || 'admin_alert'
    const title = payload.title || 'Venda Admin Alert'
    const body = payload.body || 'An administrative event occurred on Venda.'
    const category = payload.category || 'system'
    const severity = (payload.severity || 'info').toUpperCase()
    const actionLink = payload.action_url
      ? payload.action_url.startsWith('http')
        ? payload.action_url
        : `${appUrl}${payload.action_url.startsWith('/') ? '' : '/'}${payload.action_url}`
      : `${appUrl}/admin`

    const textBody = [
      `[${severity}] ${title}`,
      `Category: ${category} | Event: ${eventKey}`,
      '',
      body,
      '',
      `Open in Venda Admin: ${actionLink}`,
    ].join('\n')

    const htmlBody = `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4f46e5;">
          Venda Admin Alert (${escapeHtml(severity)} - ${escapeHtml(category)})
        </p>
        <h2 style="margin:0 0 12px;font-size:18px;color:#111827;">${escapeHtml(title)}</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#374151;">${escapeHtml(body)}</p>
        <a href="${escapeHtml(actionLink)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#4f46e5;color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;">
          Open Admin Portal
        </a>
        <p style="margin:20px 0 0;font-size:11px;color:#9ca3af;">Event key: ${escapeHtml(eventKey)}</p>
      </div>
    `

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [adminEmail],
        subject: `[Venda ${severity}] ${title}`,
        text: textBody,
        html: htmlBody,
      }),
    })

    const resendData = await resendRes.json().catch(() => ({}))
    if (!resendRes.ok) {
      return new Response(
        JSON.stringify({
          error:
            (resendData as { message?: string })?.message ||
            'Failed to send email via Resend.',
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ sent: true, id: (resendData as { id?: string })?.id ?? null }),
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
