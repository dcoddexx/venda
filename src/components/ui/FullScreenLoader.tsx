import { createPortal } from 'react-dom'
import { BrandSpinnerMark } from './BrandSpinnerMark'

interface LoadingOverlayProps {
  open: boolean
  message?: string
  helperText?: string
}

export function LoadingOverlay({
  open,
  message = 'Loading Venda...',
  helperText,
}: LoadingOverlayProps) {
  if (!open) return null

  const overlay = (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="loading-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-md pointer-events-auto"
    >
      <div className="flex w-full max-w-xs flex-col items-center rounded-2xl bg-white/95 px-8 py-6 text-center shadow-2xl ring-1 ring-slate-900/5">
        <BrandSpinnerMark size={44} />
        <p className="mt-4 text-sm font-semibold text-slate-900">{message}</p>
        {helperText && (
          <p className="mt-1 text-xs text-slate-500">{helperText}</p>
        )}
      </div>
    </div>
  )

  if (typeof document !== 'undefined') {
    return createPortal(overlay, document.body)
  }

  return overlay
}

interface FullScreenLoaderProps {
  message?: string
  helperText?: string
}

export function FullScreenLoader({
  message = 'Loading Venda...',
  helperText,
}: FullScreenLoaderProps) {
  return <LoadingOverlay open message={message} helperText={helperText} />
}
