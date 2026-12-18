import { useEffect, useRef, useState } from 'react'
import {
  Ban,
  ExternalLink,
  MoreVertical,
  Pencil,
  Share2,
} from 'lucide-react'
import type { Invoice } from '../../types/database'

interface InvoiceRowMenuProps {
  invoice: Invoice
  checkoutUrl: string
  isEditable: boolean
  isCancellable: boolean
  onEdit: () => void
  onShare: () => void
  onCancel: () => void
}

export function InvoiceRowMenu({
  invoice,
  checkoutUrl,
  isEditable,
  isCancellable,
  onEdit,
  onShare,
  onCancel,
}: InvoiceRowMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`More actions for ${invoice.short_code}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg"
        >
          <a
            href={checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            aria-label={`Open link for ${invoice.short_code}`}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <ExternalLink className="h-3.5 w-3.5 text-gray-500" />
            Open Link
          </a>

          <button
            type="button"
            role="menuitem"
            disabled={!isEditable}
            title={
              isEditable
                ? 'Edit unpaid invoice'
                : 'Locked after receipt upload, payment, or cancellation'
            }
            onClick={() => {
              setOpen(false)
              onEdit()
            }}
            aria-label={`Edit invoice ${invoice.short_code}`}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Pencil className="h-3.5 w-3.5 text-gray-500" />
            Edit Invoice
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onShare()
            }}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Share2 className="h-3.5 w-3.5 text-gray-500" />
            Share Summary
          </button>

          {isCancellable && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onCancel()
              }}
              aria-label={`Cancel invoice ${invoice.short_code}`}
              className="flex w-full items-center gap-2 border-t border-gray-100 px-3.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Ban className="h-3.5 w-3.5" />
              Cancel Invoice
            </button>
          )}
        </div>
      )}
    </div>
  )
}
