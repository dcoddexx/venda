import { Crown, X, Check } from 'lucide-react'

interface UpgradeModalProps {
  open: boolean
  limit: number
  onClose: () => void
}

export function UpgradeModal({ open, limit, onClose }: UpgradeModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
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
          You&apos;ve reached your free tier limit of{' '}
          <span className="font-semibold text-gray-900">{limit} invoices</span>. Upgrade to
          Venda Pro for unlimited order links and priority support.
        </p>

        <ul className="mt-5 space-y-2.5 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            Unlimited invoice &amp; checkout links
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            Custom store branding &amp; priority receipt alerts
          </li>
          <li className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-600" />
            Zero transaction fees on bank transfers
          </li>
        </ul>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <a
            href="https://wa.me/?text=Hi%20Venda%20Support%2C%20I%20would%20like%20to%20upgrade%20my%20account%20to%20Venda%20Pro."
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Upgrade to Pro
          </a>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  )
}
