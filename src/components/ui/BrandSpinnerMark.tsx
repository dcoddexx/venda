/**
 * Animated Segmented Checkmark "V" loading mark (Google Cloud Console-style).
 * Uses stroke-dashoffset tracing with pathLength="1" and faint anchored tracks.
 */
interface BrandSpinnerMarkProps {
  size?: number
  className?: string
}

export function BrandSpinnerMark({
  size = 48,
  className = '',
}: BrandSpinnerMarkProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        width={size}
        height={size}
        fill="none"
        aria-hidden="true"
      >
        {/* Anchored silhouette tracks */}
        <path
          d="M 7 11 L 16.5 26"
          stroke="#64748B"
          strokeOpacity="0.16"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 16.5 26 L 30 8.5"
          stroke="#64748B"
          strokeOpacity="0.16"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Animated Indigo descending stroke */}
        <path
          d="M 7 11 L 16.5 26"
          pathLength={1}
          stroke="#4F46E5"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="venda-spinner-left motion-reduce:animate-none"
        />

        {/* Animated Emerald ascending checkmark stroke */}
        <path
          d="M 16.5 26 L 30 8.5"
          pathLength={1}
          stroke="#10B981"
          strokeWidth="4.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="venda-spinner-right motion-reduce:animate-none"
        />
      </svg>
    </div>
  )
}
