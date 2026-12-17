import { useState } from 'react'
import { Check, Copy, ExternalLink, MessageCircle, Share2 } from 'lucide-react'
import { buildCheckoutUrl, formatNaira } from '../../lib/format'
import type { Invoice } from '../../types/database'

interface CopySharePanelProps {
  invoice: Invoice
  businessName: string | null | undefined
  onClose?: () => void
}

export function CopySharePanel({ invoice, businessName, onClose }: CopySharePanelProps) {
  const [copied, setCopied] = useState(false)

  const checkoutUrl = buildCheckoutUrl(invoice.short_code)

  const itemsSummary =
    invoice.invoice_items && invoice.invoice_items.length > 0
      ? invoice.invoice_items
          .map(
            (item) =>
              `- ${item.description} (x${item.quantity}): ${formatNaira(item.line_total)}`
          )
          .join('\n')
      : ''

  const whatsappMessage = [
    `Hello ${invoice.customer_name},`,
    `Here is your order invoice from *${businessName || 'Venda Store'}* (#${invoice.short_code}):`,
    '',
    itemsSummary,
    invoice.delivery_fee > 0 ? `Delivery: ${formatNaira(invoice.delivery_fee)}` : null,
    invoice.discount_amount > 0 ? `Discount: -${formatNaira(invoice.discount_amount)}` : null,
    invoice.vat_applied ? `VAT (${invoice.vat_rate_snapshot}%): ${formatNaira(invoice.vat_amount)}` : null,
    `*Total Due: ${formatNaira(invoice.total_amount)}*`,
    '',
    `View invoice, bank details & upload receipt here:`,
    checkoutUrl,
  ]
    .filter((line) => line !== null && line !== '')
    .join('\n')

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(checkoutUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback
      const input = document.createElement('input')
      input.value = checkoutUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Share2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Invoice #{invoice.short_code} Ready to Share
            </h3>
            <p className="text-xs text-gray-600">
              For {invoice.customer_name} • {formatNaira(invoice.total_amount)}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-gray-500 hover:text-gray-800"
          >
            Dismiss
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3 py-2">
        <span className="flex-1 truncate font-mono text-xs text-gray-700">
          {checkoutUrl}
        </span>
        <a
          href={checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          title="Open checkout link"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleCopyLink}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-600 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-700">Link Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copy Link (IG / FB DM)
            </>
          )}
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <MessageCircle className="h-4 w-4" />
          Share to WhatsApp
        </a>
      </div>
    </div>
  )
}
