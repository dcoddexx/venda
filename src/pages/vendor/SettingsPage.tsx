import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  Landmark,
  Settings as SettingsIcon,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { BusinessProfileForm } from '../../components/vendor/BusinessProfileForm'
import { NoticeBanner } from '../../components/layout/NoticeBanner'
import { LoadingOverlay } from '../../components/ui/FullScreenLoader'
import { MfaSecurityCard } from '../../components/security/MfaSecurityCard'
import {
  manageProSubscription,
  startProCheckout,
  verifyProPayment,
  type ProCheckoutMode,
} from '../../lib/billing'
import { formatNaira, formatShortDate } from '../../lib/format'

export function SettingsPage() {
  const { user, profile, appSettings, refreshProfile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [billingLoadingMsg, setBillingLoadingMsg] = useState<string | null>(null)
  const [billingSuccess, setBillingSuccess] = useState<string | null>(null)
  const [billingError, setBillingError] = useState<string | null>(null)

  const billingParam = searchParams.get('billing')
  const referenceParam = searchParams.get('reference') || searchParams.get('trxref')

  useEffect(() => {
    if (billingParam !== 'verify' || !referenceParam || !user) return

    let cancelled = false
    const runVerify = async () => {
      setBillingError(null)
      setBillingSuccess(null)
      setBillingLoadingMsg('Verifying your payment...')
      try {
        await verifyProPayment(referenceParam)
        await refreshProfile()
        if (!cancelled) {
          setBillingSuccess('Your Venda Pro subscription is now active!')
        }
      } catch (err) {
        if (!cancelled) {
          setBillingError(
            err instanceof Error ? err.message : 'Unable to verify payment.'
          )
        }
      } finally {
        if (!cancelled) {
          setBillingLoadingMsg(null)
          setSearchParams({}, { replace: true })
        }
      }
    }

    void runVerify()
    return () => {
      cancelled = true
    }
  }, [billingParam, referenceParam, user, refreshProfile, setSearchParams])

  if (!user) return null

  const handleCheckout = async (mode: ProCheckoutMode) => {
    setBillingError(null)
    setBillingSuccess(null)
    setBillingLoadingMsg('Opening Paystack checkout...')
    try {
      const url = await startProCheckout(mode)
      window.location.assign(url)
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to start Paystack checkout.'
      )
      setBillingLoadingMsg(null)
    }
  }

  const handleManageLink = async () => {
    setBillingError(null)
    setBillingLoadingMsg('Opening Paystack billing portal...')
    try {
      const res = await manageProSubscription('manage_link')
      if (res.link) {
        window.open(res.link, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to open billing portal.'
      )
    } finally {
      setBillingLoadingMsg(null)
    }
  }

  const handleCancelAutoRenew = async () => {
    setBillingError(null)
    setBillingLoadingMsg('Updating subscription...')
    try {
      await manageProSubscription('cancel')
      await refreshProfile()
      setBillingSuccess(
        'Auto-renew cancelled. Your Pro access remains active until the end of your current period.'
      )
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to cancel auto-renew.'
      )
    } finally {
      setBillingLoadingMsg(null)
    }
  }

  const monthlyPrice = appSettings.pro_monthly_price_ngn ?? 2400
  const annualPrice = appSettings.pro_annual_price_ngn ?? 24000
  const passPrice = appSettings.pro_one_time_pass_price_ngn ?? 2400
  const subStatus = profile?.pro_subscription_status ?? 'inactive'

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
      <LoadingOverlay
        open={billingLoadingMsg !== null}
        message={billingLoadingMsg ?? 'Processing...'}
      />

      <NoticeBanner />
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900">
            <SettingsIcon className="h-6 w-6 text-indigo-600" />
            Store &amp; Bank Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Update your business branding, WhatsApp number, and bank account details.
          </p>
        </div>
        {profile && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
              profile.plan_tier === 'pro'
                ? 'bg-indigo-100 text-indigo-700'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            {profile.plan_tier} Plan
          </span>
        )}
      </div>

      {/* Subscription & Billing Card */}
      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Subscription &amp; Billing
              </h2>
              <p className="text-xs text-gray-500">
                {profile?.plan_tier === 'pro'
                  ? 'Unlimited invoices enabled on your store'
                  : `Free tier: up to ${appSettings.free_invoice_limit} invoices`}
              </p>
            </div>
          </div>

          {profile?.plan_tier === 'pro' && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              {subStatus === 'non_renewing'
                ? profile.pro_billing_cycle === 'one_time_pass'
                  ? '30-Day Pass'
                  : 'Non-renewing'
                : subStatus === 'attention'
                  ? 'Payment Attention'
                  : 'Active'}
            </span>
          )}
        </div>

        {billingSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            {billingSuccess}
          </div>
        )}

        {billingError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {billingError}
          </div>
        )}

        {profile?.plan_tier === 'pro' ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-700">
              <div className="flex justify-between">
                <span>Billing Cycle</span>
                <span className="font-semibold uppercase text-gray-900">
                  {profile.pro_billing_cycle || 'Pro'}
                </span>
              </div>
              {profile.pro_current_period_end && (
                <div className="mt-1.5 flex justify-between">
                  <span>Current Period Ends</span>
                  <span className="font-semibold text-gray-900">
                    {formatShortDate(profile.pro_current_period_end)}
                  </span>
                </div>
              )}
            </div>

            {profile.paystack_subscription_code && (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleManageLink()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  Manage Card / Billing
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>

                {subStatus === 'active' && (
                  <button
                    type="button"
                    onClick={() => void handleCancelAutoRenew()}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Cancel Auto-Renew
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => void handleCheckout('monthly_auto')}
                className="flex flex-col items-start rounded-xl bg-indigo-600 p-3.5 text-left text-white shadow-xs transition hover:bg-indigo-700"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-100">
                  <CreditCard className="h-3.5 w-3.5" />
                  Monthly Auto
                </span>
                <span className="mt-1 text-base font-bold tabular-nums">
                  {formatNaira(monthlyPrice)}/mo
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCheckout('annual_auto')}
                className="flex flex-col items-start rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-left text-indigo-950 transition hover:bg-indigo-100"
              >
                <span className="text-xs font-semibold text-indigo-700">
                  Annual (2 mo free)
                </span>
                <span className="mt-1 text-base font-bold tabular-nums">
                  {formatNaira(annualPrice)}/yr
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCheckout('monthly_pass_transfer')}
                className="flex flex-col items-start rounded-xl border border-gray-300 bg-white p-3.5 text-left text-gray-900 transition hover:bg-gray-50"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                  <Landmark className="h-3.5 w-3.5" />
                  30-Day Pass
                </span>
                <span className="mt-1 text-base font-bold tabular-nums">
                  {formatNaira(passPrice)}
                </span>
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-gray-500">
              0% commission on your customer sales. Auto-renew supports Card or Direct
              Debit (Nigeria); Bank Transfer gives a 30-day pass with renewal reminders.
            </p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <BusinessProfileForm
          userId={user.id}
          profile={profile}
          submitLabel="Save Changes"
          onSuccess={async () => {
            await refreshProfile()
          }}
        />
      </div>

      <MfaSecurityCard />
    </div>
  )
}
