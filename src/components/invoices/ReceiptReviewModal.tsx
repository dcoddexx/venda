import { useState } from 'react'
import { CheckCircle2, ExternalLink, Receipt, User, X } from 'lucide-react'
import { formatDateTime, formatNaira } from '../../lib/format'
import type { Invoice } from '../../types/database'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface ReceiptReviewModalProps {
  invoice: Invoice | null
  onClose: () => void
  onConfirmPayment: (invoice: Invoice) => Promise<void>
}

export function ReceiptReviewModal({
  invoice,
  onClose,
  onConfirmPayment,
}: ReceiptReviewModalProps) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!invoice) return null

  const proofs = invoice.payment_proofs ?? []
  const latestProof = proofs[0]

  const handleConfirm = async () => {
    setError(null)
    setConfirming(true)
    try {
      await onConfirmPayment(invoice)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm payment.')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-xs">
      <LoadingOverlay open={confirming} message="Updating payment status..." />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          aria-label="Close receipt review"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Payment Proof — #{invoice.short_code}
            </h2>
            <p className="text-xs text-gray-500">
              Expected Total:{' '}
              <span className="font-semibold text-gray-900">
                {formatNaira(invoice.total_amount)}
              </span>
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {latestProof ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-gray-700">
                  <User className="h-4 w-4 text-gray-400" />
                  Sender Name
                </span>
                <span className="font-semibold text-gray-900">{latestProof.sender_name}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-gray-500">
                <span>Submitted</span>
                <span>{formatDateTime(latestProof.submitted_at)}</span>
              </div>
              {latestProof.verified_at && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-emerald-700">
                  <span>Verified</span>
                  <span>{formatDateTime(latestProof.verified_at)}</span>
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
              <img
                src={latestProof.receipt_url}
                alt={`Transfer receipt from ${latestProof.sender_name}`}
                className="max-h-80 w-full object-contain"
              />
            </div>

            <a
              href={latestProof.receipt_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Open full-size receipt
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
            No receipt image uploaded yet for this order.
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          {invoice.status !== 'paid' && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirming ? 'Confirming...' : 'Confirm Payment'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
