import { Link } from 'react-router-dom'
import { LifeBuoy, Mail } from 'lucide-react'
import { PublicLayout } from '../../components/layout/PublicLayout'
import { useAuth } from '../../hooks/useAuth'

export function ContactPage() {
  const { user } = useAuth()
  const supportEmail =
    (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ||
    'support@venda.ng'

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Contact Us
        </span>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
          We are here to help
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-600 sm:text-base">
          Need help with your Venda store, billing, or a specific invoice? Reach out
          through your vendor support inbox or email us directly.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <LifeBuoy className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 text-base font-bold text-gray-900">
              In-App Vendor Support
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              Logged-in vendors can submit support tickets tied directly to an invoice
              short code and track replies in real time.
            </p>
            <Link
              to={user ? '/support' : '/login'}
              className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {user ? 'Open Support Inbox' : 'Sign In for Support'}
            </Link>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <Mail className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-3 text-base font-bold text-gray-900">
              Email Support
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              For general inquiries, privacy requests, or account assistance, send an
              email to our support desk.
            </p>
            <a
              href={`mailto:${supportEmail}`}
              className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-900 hover:bg-gray-50"
            >
              {supportEmail}
            </a>
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
