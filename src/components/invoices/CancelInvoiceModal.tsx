import { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { formatNaira } from '../../lib/format'
import type { Invoice } from '../../types/database'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface CancelInvoiceModalProps {
  invoice: Invoice | null
  onClose: () => void
  onConfirmCancel: (invoice: Invoice) => Promise<void>
}

export function CancelInvoiceModal({
  invoice,
  onClose,
  onConfirmCancel,
}: CancelInvoiceModalProps) {
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!invoice) return null

  const handleConfirm = async () => {
    setError(null)
    setCancelling(true)
    try {
      await onConfirmCancel(invoice)
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to cancel this invoice.'
      )
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs">
      <LoadingOverlay open={cancelling} message="Cancelling invoice..." />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-invoice-title"
        className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={cancelling}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
          aria-label="Close cancel invoice modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <h2 id="cancel-invoice-title" className="text-lg font-bold text-gray-900">
          Cancel Invoice #{invoice.short_code}?
        </h2>

        <p className="mt-2 text-sm text-gray-600">
          You are about to cancel the unpaid invoice for{' '}
          <span className="font-semibold text-gray-900">{invoice.customer_name}</span>{' '}
          (<span className="font-semibold tabular-nums">{formatNaira(invoice.total_amount)}</span>).
        </p>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
          <p>
            The checkout link will immediately stop accepting payment proofs, and this
            action cannot be undone. Cancelling an invoice does not restore free
            invoice quota.
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={cancelling}
            onClick={onClose}
            className="flex min-h-[42px] items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Keep Invoice
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={() => void handleConfirm()}
            className="flex min-h-[42px] items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
          >
            {cancelling ? 'Cancelling...' : 'Confirm Cancel Invoice'}
          </button>
        </div>
      </div>
    </div>
  )
}
