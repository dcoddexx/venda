/**
 * Drop-in swap point for the future animated Venda logo spinner.
 * Replace this component's SVG internals with the official animated Venda logo
 * when ready, with zero refactoring needed across FullScreenLoader or pages.
 */
interface BrandSpinnerMarkProps {
  size?: number
  className?: string
}

export function BrandSpinnerMark({
  size = 44,
  className = '',
}: BrandSpinnerMarkProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        fill="none"
        className="animate-spin motion-reduce:animate-none"
        style={{ animationDuration: '1.15s' }}
      >
        <defs>
          <linearGradient id="venda-spinner-arc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeWidth="3"
          className="text-slate-200"
        />
        <path
          d="M24 4a20 20 0 0 1 18.8 13.2"
          stroke="url(#venda-spinner-arc)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>

      <span className="absolute h-2.5 w-2.5 rounded-full bg-indigo-600 animate-pulse motion-reduce:animate-none" />
    </div>
  )
}
