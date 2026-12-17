import { supabase } from './supabase'

export type ProCheckoutMode =
  | 'monthly_auto'
  | 'annual_auto'
  | 'monthly_pass_transfer'

export async function startProCheckout(mode: ProCheckoutMode): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-pro-checkout', {
    body: { mode },
  })

  if (error) {
    throw new Error(error.message || 'Unable to start Paystack checkout.')
  }

  const payload = data as { authorization_url?: string; error?: string } | null
  if (payload?.error || !payload?.authorization_url) {
    throw new Error(
      payload?.error || 'Paystack checkout URL was not returned.'
    )
  }

  return payload.authorization_url
}

export async function verifyProPayment(reference: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('verify-pro-payment', {
    body: { reference },
  })

  if (error) {
    throw new Error(error.message || 'Unable to verify Paystack payment.')
  }

  const payload = data as { ok?: boolean; error?: string } | null
  if (!payload?.ok) {
    throw new Error(payload?.error || 'Payment verification did not succeed.')
  }
}

export async function manageProSubscription(
  action: 'manage_link' | 'cancel'
): Promise<{ link?: string; status?: string }> {
  const { data, error } = await supabase.functions.invoke(
    'manage-pro-subscription',
    { body: { action } }
  )

  if (error) {
    throw new Error(error.message || 'Unable to update subscription.')
  }

  const payload = data as { link?: string; status?: string; error?: string } | null
  if (payload?.error) {
    throw new Error(payload.error)
  }

  return payload ?? {}
}
