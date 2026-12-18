import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './supabase'

export type ProCheckoutMode =
  | 'monthly_auto'
  | 'annual_auto'
  | 'monthly_pass_transfer'

export async function extractFunctionErrorMessage(
  error: unknown,
  fallback: string
): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const payload = (await error.context.json()) as {
        error?: string
        message?: string
      } | null
      if (payload?.error) return payload.error
      if (payload?.message) return payload.message
    } catch {
      try {
        const text = await error.context.text()
        if (text && text.trim().length > 0) return text.trim()
      } catch {
        // ignore body read failures
      }
    }
    return fallback
  }

  if (error instanceof FunctionsRelayError) {
    return error.message || 'Unable to reach server function. Please try again.'
  }

  if (error instanceof FunctionsFetchError) {
    return 'Network error while contacting server. Please check your connection.'
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

export async function startProCheckout(mode: ProCheckoutMode): Promise<string> {
  const { data, error } = await supabase.functions.invoke('create-pro-checkout', {
    body: { mode },
  })

  if (error) {
    const msg = await extractFunctionErrorMessage(
      error,
      'Unable to start Paystack checkout.'
    )
    throw new Error(msg)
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
    const msg = await extractFunctionErrorMessage(
      error,
      'Unable to verify Paystack payment.'
    )
    throw new Error(msg)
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
    const msg = await extractFunctionErrorMessage(
      error,
      'Unable to update subscription.'
    )
    throw new Error(msg)
  }

  const payload = data as { link?: string; status?: string; error?: string } | null
  if (payload?.error) {
    throw new Error(payload.error)
  }

  return payload ?? {}
}
