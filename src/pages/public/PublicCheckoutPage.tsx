import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  formatDateTime,
  formatNaira,
  getInitials,
  normalizeWhatsAppNumber,
} from '../../lib/format'
import type { PublicInvoicePayload } from '../../types/database'

const MAX_RECEIPT_BYTES = 2 * 1024 * 1024 // 2MB

export function PublicCheckoutPage() {
  const { shortCode } = useParams<{ shortCode: string }>()
  const [invoice, setInvoice] = useState<PublicInvoicePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [copiedAcct, setCopiedAcct] = useState(false)
  const [senderName, setSenderName] = useState('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [computedExpired, setComputedExpired] = useState(false)

  const loadInvoice = useCallback(async () => {
    const cleanCode = shortCode?.trim()
    if (!cleanCode) {
      setNotFound(true)
      setLoading(false)
      return
    }

    setLoadError(null)
    setNotFound(false)

    try {
      const { data, error } = await supabase.rpc('get_public_invoice', {
        p_short_code: cleanCode,
      })

      if (error) {
        setLoadError('Unable to load this invoice right now. Please check your connection and try again.')
        return
      }

      if (!data) {
        setNotFound(true)
        return
      }

      const payload = (Array.isArray(data) ? data[0] : data) as PublicInvoicePayload | null
      if (!payload || !payload.id) {
        setNotFound(true)
        return
      }

      setInvoice(payload)
      const expiredByTime = Boolean(
        payload.expires_at &&
          new Date(payload.expires_at).getTime() < Date.now() &&
          payload.status === 'unpaid'
      )
      setComputedExpired(Boolean(payload.is_expired) || expiredByTime)
      if (payload.status === 'receipt_uploaded' || payload.status === 'paid') {
        setSubmitted(true)
      }
    } catch {
      setLoadError('Network error while loading invoice. Please tap Retry.')
    } finally {
      setLoading(false)
    }
  }, [shortCode])

  useEffect(() => {
    const run = async () => {
      await loadInvoice()
    }
    void run()
  }, [loadInvoice])

  const handleCopyAccount = async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber)
    } catch {
      const input = document.createElement('input')
      input.value = accountNumber
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopiedAcct(true)
    setTimeout(() => setCopiedAcct(false), 2000)
  }

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null)
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setUploadError('Please upload an image screenshot (PNG, JPG, WebP) or PDF receipt.')
      return
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setUploadError('Receipt file must be 2MB or smaller.')
      return
    }

    setReceiptFile(file)
    if (file.type.startsWith('image/')) {
      setReceiptPreview(URL.createObjectURL(file))
    } else {
      setReceiptPreview(null)
    }
  }

  const handleSubmitReceipt = async (e: FormEvent) => {
    e.preventDefault()
    if (!invoice || !shortCode) return
    setUploadError(null)

    if (!senderName.trim()) {
      setUploadError('Please enter the bank account sender name.')
      return
    }
    if (!receiptFile) {
      setUploadError('Please attach your bank transfer receipt screenshot.')
      return
    }

    setSubmitting(true)
    try {
      const ext = receiptFile.name.split('.').pop()?.toLowerCase() || 'png'
      const filePath = `${invoice.short_code}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`

      const { error: storageError } = await supabase.storage
        .from('receipts')
        .upload(filePath, receiptFile, { upsert: false })

      if (storageError) {
        throw new Error(`Upload failed: ${storageError.message}`)
      }

      const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(filePath)
      const receiptUrl = urlData.publicUrl

      const rpcArgs: Record<string, unknown> = {
        p_short_code: shortCode.trim(),
        p_sender_name: senderName.trim(),
        p_receipt_url: receiptUrl,
      }
      if (typeof invoice.revision === 'number') {
        rpcArgs.p_expected_revision = invoice.revision
      }

      const { error: rpcError } = await supabase.rpc('submit_payment_proof', rpcArgs)

      if (rpcError) {
        throw new Error(rpcError.message)
      }

      setSubmitted(true)
      await loadInvoice()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not submit payment proof.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          <p className="text-sm font-medium text-gray-500">Loading invoice...</p>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Connection Issue</h1>
          <p className="mt-2 text-sm text-gray-600">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void loadInvoice()
            }}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  if (notFound || !invoice) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Invoice Not Found</h1>
          <p className="mt-2 text-sm text-gray-600">
            This invoice link is invalid or may have been removed. Please check the link or ask
            the seller for a new one.
          </p>
        </div>
      </div>
    )
  }

  const isExpired = computedExpired

  const sellerWa = normalizeWhatsAppNumber(invoice.seller?.whatsapp_number)
  const sellerWaLink = sellerWa
    ? `https://wa.me/${sellerWa}?text=${encodeURIComponent(
        `Hi ${invoice.seller?.business_name || ''}, regarding invoice #${invoice.short_code}`
      )}`
    : null

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-md space-y-4">
        {/* Vendor Branding Header */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-indigo-600 text-sm font-bold text-white">
                  {invoice.seller?.logo_url ? (
                    <img
                      src={invoice.seller.logo_url}
                      alt={invoice.seller.business_name ?? 'Seller'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(invoice.seller?.business_name)
                  )}
                </div>
                {invoice.seller?.is_online && (
                  <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                )}
              </div>
              <div>
                <h1 className="text-base font-bold text-gray-900">
                  {invoice.seller?.business_name || 'Venda Merchant'}
                </h1>
                <p className="font-mono text-xs text-gray-500">
                  Invoice #{invoice.short_code}
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                invoice.status === 'paid'
                  ? 'bg-emerald-50 text-emerald-700'
                  : invoice.status === 'receipt_uploaded'
                    ? 'bg-amber-50 text-amber-700'
                    : isExpired
                      ? 'bg-red-50 text-red-700'
                      : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              {invoice.status === 'paid'
                ? 'Paid'
                : invoice.status === 'receipt_uploaded'
                  ? 'Pending Review'
                  : isExpired
                    ? 'Expired'
                    : 'Awaiting Payment'}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
            <div>
              Billed to:{' '}
              <span className="font-semibold text-gray-900">{invoice.customer_name}</span>
            </div>
            {((invoice.revision ?? 1) > 1 || invoice.last_edited_at) && (
              <span
                data-testid="invoice-updated-badge"
                className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700"
              >
                Updated {invoice.last_edited_at ? formatDateTime(invoice.last_edited_at) : `Rev ${invoice.revision}`}
              </span>
            )}
          </div>
        </div>

        {/* Expired Notice */}
        {isExpired && invoice.status === 'unpaid' ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-xs">
            <Clock className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="mt-3 text-lg font-bold text-gray-900">
              This Invoice Link Has Expired
            </h2>
            <p className="mt-2 text-sm text-gray-700">
              For your security and accurate stock availability, please request a fresh
              checkout link from{' '}
              <span className="font-semibold">
                {invoice.seller?.business_name || 'the seller'}
              </span>
              .
            </p>
            {sellerWaLink && (
              <a
                href={sellerWaLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Message Seller on WhatsApp
              </a>
            )}
          </div>
        ) : (
          <>
            {/* Order Summary */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Order Breakdown
              </h2>

              <ul className="mt-3 divide-y divide-gray-100">
                {(invoice.items ?? []).map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-gray-900">{item.description}</p>
                      <p className="text-xs text-gray-500">
                        {item.quantity} x {formatNaira(item.unit_price)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-gray-900">
                      {formatNaira(item.line_total)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 space-y-1.5 border-t border-gray-100 pt-3 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatNaira(invoice.subtotal)}</span>
                </div>
                {Number(invoice.delivery_fee) > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Delivery Fee</span>
                    <span className="tabular-nums">{formatNaira(invoice.delivery_fee)}</span>
                  </div>
                )}
                {Number(invoice.discount_amount) > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatNaira(invoice.discount_amount)}</span>
                  </div>
                )}
                {invoice.vat_applied && (
                  <div className="flex justify-between text-gray-600">
                    <span>VAT ({invoice.vat_rate_snapshot}%)</span>
                    <span className="tabular-nums">{formatNaira(invoice.vat_amount)}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-gray-900 px-4 py-3.5 text-white">
                <span className="text-sm font-medium text-gray-200">Total Amount Due</span>
                <span className="text-xl font-bold tabular-nums">
                  {formatNaira(invoice.total_amount)}
                </span>
              </div>

              {invoice.notes && (
                <p className="mt-3 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                  <span className="font-semibold text-gray-800">Note:</span> {invoice.notes}
                </p>
              )}
            </div>

            {/* Bank Transfer Details */}
            {invoice.status !== 'paid' && (
              <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-sm font-bold text-gray-900">
                    Pay via Bank Transfer
                  </h2>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Transfer the exact amount above to the seller&apos;s bank account, then upload
                  your receipt below.
                </p>

                <div className="mt-4 space-y-2.5 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Bank</span>
                    <span className="font-semibold text-gray-900">
                      {invoice.seller?.bank_name || '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500">Account No.</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold tracking-wider text-gray-900">
                        {invoice.seller?.account_number || '—'}
                      </span>
                      {invoice.seller?.account_number && (
                        <button
                          type="button"
                          onClick={() => handleCopyAccount(invoice.seller.account_number!)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-indigo-700"
                        >
                          {copiedAcct ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Account Name</span>
                    <span className="font-semibold text-gray-900">
                      {invoice.seller?.account_name || '—'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Payment Status or Upload Receipt Form */}
            {invoice.status === 'paid' ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h2 className="mt-3 text-lg font-bold text-gray-900">Payment Confirmed</h2>
                <p className="mt-1 text-sm text-gray-700">
                  {invoice.seller?.business_name || 'The seller'} has verified your transfer.
                  Thank you for your order!
                </p>
              </div>
            ) : submitted || invoice.status === 'receipt_uploaded' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
                <Receipt className="mx-auto h-10 w-10 text-amber-600" />
                <h2 className="mt-3 text-lg font-bold text-gray-900">
                  Receipt Submitted!
                </h2>
                <p className="mt-1.5 text-sm text-gray-700">
                  We&apos;ve sent your transfer proof to{' '}
                  <span className="font-semibold">
                    {invoice.seller?.business_name || 'the seller'}
                  </span>{' '}
                  for confirmation.
                </p>
                {invoice.expires_at && (
                  <p className="mt-2 text-xs text-gray-500">
                    Submitted on {formatDateTime(new Date().toISOString())}
                  </p>
                )}
                {sellerWaLink && (
                  <a
                    href={sellerWaLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Notify Seller on WhatsApp
                  </a>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSubmitReceipt}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs"
              >
                <h2 className="text-sm font-bold text-gray-900">
                  I Have Paid / Upload Receipt
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Upload your transfer screenshot so the seller can confirm and dispatch your order.
                </p>

                {uploadError && (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {uploadError}
                  </div>
                )}

                <div className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="sender-name"
                      className="mb-1 block text-xs font-semibold text-gray-700"
                    >
                      Sender Account Name *
                    </label>
                    <input
                      id="sender-name"
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Name on the bank account you paid from"
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Transfer Receipt Screenshot (Max 2MB) *
                    </label>
                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                      <Upload className="h-6 w-6 text-indigo-600" />
                      <span className="mt-2 text-xs font-semibold text-gray-700">
                        {receiptFile ? receiptFile.name : 'Tap to choose receipt image'}
                      </span>
                      <span className="mt-0.5 text-[11px] text-gray-400">
                        PNG, JPG, WebP or PDF up to 2MB
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                    </label>

                    {receiptPreview && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-gray-200">
                        <img
                          src={receiptPreview}
                          alt="Receipt preview"
                          className="max-h-48 w-full object-contain bg-gray-100"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? 'Uploading Receipt...' : 'Submit Payment Proof'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        <p className="flex items-center justify-center gap-1.5 pb-4 text-xs text-gray-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          Powered by Venda
        </p>
      </div>
    </div>
  )
}
