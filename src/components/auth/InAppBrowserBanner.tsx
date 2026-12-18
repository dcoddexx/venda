import { useState } from 'react'
import { AlertTriangle, Check, Copy } from 'lucide-react'

interface InAppBrowserBannerProps {
  appName: string | null
  highlighted?: boolean
}

export function InAppBrowserBanner({
  appName,
  highlighted = false,
}: InAppBrowserBannerProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const input = document.createElement('input')
      input.value = url
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div
      id="in-app-browser-banner"
      data-testid="in-app-browser-banner"
      className={`mb-5 rounded-2xl border p-4 text-xs transition ${
        highlighted
          ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/50'
          : 'border-amber-200 bg-amber-50'
      }`}
    >
      <div className="flex items-start gap-2.5 text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="flex-1">
          <p className="font-bold">
            Google Sign-In is blocked inside {appName || "this app"}'s built-in browser.
          </p>
          <p className="mt-1 leading-relaxed text-amber-900">
            Use Email and Password below, or open Venda in Chrome or Safari. Tap the
            menu icon (...) and choose &quot;Open in browser&quot;.
          </p>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-900 shadow-2xs hover:bg-amber-100/60"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Link copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy page link
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
