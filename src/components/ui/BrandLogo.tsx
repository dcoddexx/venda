import { Link, useLocation } from 'react-router-dom'

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showWordmark?: boolean
  theme?: 'light' | 'dark'
  to?: string | null
  className?: string
}

const SIZE_MAP = {
  sm: { box: 28, text: 'text-base' },
  md: { box: 34, text: 'text-lg' },
  lg: { box: 42, text: 'text-xl' },
} as const

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  theme = 'light',
  to = '/',
  className = '',
}: BrandLogoProps) {
  const location = useLocation()
  const dims = SIZE_MAP[size]

  const content = (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`inline-flex items-center justify-center rounded-xl border p-1 shadow-xs transition-transform group-hover:scale-[1.03] ${
          theme === 'dark'
            ? 'border-white/15 bg-white/95'
            : 'border-slate-200 bg-white'
        }`}
      >
        <svg
          viewBox="0 0 36 36"
          width={dims.box - 8}
          height={dims.box - 8}
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M 7 11 L 16.5 26"
            stroke="#4F46E5"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 16.5 26 L 30 8.5"
            stroke="#10B981"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={`${dims.text} font-bold tracking-tight ${
            theme === 'dark' ? 'text-white' : 'text-gray-900'
          }`}
        >
          Venda
        </span>
      )}
    </span>
  )

  if (!to) {
    return content
  }

  return (
    <Link
      to={to}
      aria-label="Venda home"
      onClick={(e) => {
        if (to === '/' && location.pathname === '/') {
          e.preventDefault()
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }
      }}
      className="group inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      {content}
    </Link>
  )
}
