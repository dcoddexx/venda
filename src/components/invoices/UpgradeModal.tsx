import { useState } from 'react'
import { Check, CreditCard, Crown, Landmark, X } from 'lucide-react'
import { startProCheckout, type ProCheckoutMode } from '../../lib/billing'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface UpgradeModalProps {
  open: boolean
  limit: number
  onClose: () => void
}

export function UpgradeModal({ open, limit, onClose }: UpgradeModalProps) {
  const [loadingMode, setLoadingMode] = useState<ProCheckoutMode | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleCheckout = async (mode: ProCheckoutMode) => {
    setError(null)
    setLoadingMode(mode)
    try {
      const url = await startProCheckout(mode)
      window.location.assign(url)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open Paystack checkout.'
      )
      setLoadingMode(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs">
      <LoadingOverlay
        open={loadingMode !== null}
        message="Opening Paystack checkout..."
      />

      <div className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
          <Crown className="h-6 w-6" />
        </div>

        <h2 className="text-xl font-bold text-gray-900">
          Free Invoice Limit Reached
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          You have reached your free tier limit of{' '}
          <span className="font-semibold text-gray-900">{limit} invoices</span>. Upgrade to
          Venda Pro for unlimited order links and custom branding.
        </p>

        <ul className="mt-4 space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-700">
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            Unlimited invoice &amp; checkout links
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            0% commission on all customer bank transfers
          </li>
        </ul>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={loadingMode !== null}
            onClick={() => void handleCheckout('monthly_auto')}
            className="flex min-h-[46px] w-full items-center justify-between rounded-xl bg-indigo-600 px-4 py-3 text-left text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <span className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Pro Monthly Auto-Renew
            </span>
            <span className="font-bold tabular-nums">₦2,400/mo</span>
          </button>

          <button
            type="button"
            disabled={loadingMode !== null}
            onClick={() => void handleCheckout('annual_auto')}
            className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left text-sm font-semibold text-indigo-900 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            <span>Pro Annual Auto-Renew (Save ₦4,800)</span>
            <span className="font-bold tabular-nums">₦24,000/yr</span>
          </button>

          <button
            type="button"
            disabled={loadingMode !== null}
            onClick={() => void handleCheckout('monthly_pass_transfer')}
            className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-gray-300 bg-white px-4 py-3 text-left text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:opacity-60"
          >
            <span className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-gray-600" />
              1-Month Transfer Pass (30 days)
            </span>
            <span className="font-bold tabular-nums">₦2,400</span>
          </button>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-gray-500">
          0% commission on your customer sales. Auto-renew supports Card or Direct Debit
          (Nigeria); Bank Transfer gives a 30-day pass with renewal reminders.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 flex min-h-[42px] w-full items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
        >
          Maybe Later
        </button>
      </div>
    </div>
  )
}
