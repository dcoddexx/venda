import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import type { ReactNode } from 'react'

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { pathname } = useLocation()

  const linkClass = (path: string) =>
    `transition ${
      pathname === path
        ? 'font-semibold text-white'
        : 'text-gray-300 hover:text-white'
    }`

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-40 border-b border-gray-800/80 bg-[#111827]/95 text-white backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-sm">
              V
            </div>
            <span className="text-lg font-bold tracking-tight text-white">
              Venda
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
            <Link to="/pricing" className={linkClass('/pricing')}>
              Pricing
            </Link>
            <Link to="/about" className={linkClass('/about')}>
              About
            </Link>
            <Link to="/contact" className={linkClass('/contact')}>
              Contact
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
              >
                Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3 py-2 text-sm font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                >
                  Start Free
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="border-t border-gray-200 bg-white py-8 text-xs text-gray-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <p className="font-medium text-gray-700">
            Venda - Instant Order &amp; Invoice Links for Nigerian Social Vendors
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link to="/" className="hover:text-gray-900">
              Home
            </Link>
            <Link to="/pricing" className="hover:text-gray-900">
              Pricing
            </Link>
            <Link to="/about" className="hover:text-gray-900">
              About
            </Link>
            <Link to="/contact" className="hover:text-gray-900">
              Contact
            </Link>
            <Link to="/privacy" className="hover:text-gray-900">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-gray-900">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
