import { Link } from 'react-router-dom'
import { Check, HelpCircle } from 'lucide-react'
import { PublicLayout } from '../../components/layout/PublicLayout'
import { useAuth } from '../../hooks/useAuth'

export function PricingPage() {
  const { user } = useAuth()

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Transparent Pricing
          </span>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            Start free, upgrade when your orders grow
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-gray-600 sm:text-base">
            0% commission on your customer sales. Buyers transfer directly to your bank
            account while Venda keeps your invoices and receipts organized.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {/* Free */}
          <div className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Free</h2>
              <p className="mt-1 text-xs text-gray-500">
                Test Venda with your first customers
              </p>
              <p className="mt-5 text-4xl font-extrabold tabular-nums text-gray-900">
                ₦0
                <span className="text-sm font-normal text-gray-500"> / forever</span>
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-gray-700">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Up to 5 order invoices
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Permanent /i/shortCode links
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Bank transfer receipt verification
                </li>
              </ul>
            </div>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-50"
            >
              {user ? 'Go to Dashboard' : 'Start Free'}
            </Link>
          </div>

          {/* Pro Monthly */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-indigo-600 bg-white p-6 shadow-md">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">Pro Monthly</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Most Popular
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                For growing WhatsApp &amp; Instagram sellers
              </p>
              <p className="mt-5 text-4xl font-extrabold tabular-nums text-gray-900">
                ₦2,400
                <span className="text-sm font-normal text-gray-500"> / month</span>
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-gray-700">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Unlimited order &amp; invoice links
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Card, Direct Debit, or 30-day Transfer Pass
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  0% commission on customer sales
                </li>
              </ul>
            </div>
            <Link
              to={user ? '/settings' : '/register'}
              className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {user ? 'Upgrade in Settings' : 'Get Started'}
            </Link>
          </div>

          {/* Pro Annual */}
          <div className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">Pro Annual</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  2 Months Free
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Save ₦4,800 per year with annual billing
              </p>
              <p className="mt-5 text-4xl font-extrabold tabular-nums text-gray-900">
                ₦24,000
                <span className="text-sm font-normal text-gray-500"> / year</span>
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-gray-700">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Everything in Pro Monthly
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  365 days of unlimited invoices
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  Cancel auto-renew anytime
                </li>
              </ul>
            </div>
            <Link
              to={user ? '/settings' : '/register'}
              className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-indigo-600 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              {user ? 'Choose Annual in Settings' : 'Get Started'}
            </Link>
          </div>
        </div>

        {/* FAQ */}
        <div className="mt-14 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-gray-900">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Does Venda take a cut from my customer transfers?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                No. Venda charges 0% commission on your sales. Buyers transfer directly
                to your personal or business Nigerian bank account.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Can I pay for Pro without a recurring card?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                Yes. Choose the 1-Month Transfer Pass (₦2,400) via Paystack to pay by
                bank transfer or USSD for 30 days of Pro access, with no auto-debit.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                What happens if I cancel Pro auto-renew?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                You keep full Pro access until the end of your current paid billing
                period. Your existing invoices and links remain intact.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Are Paystack card fees added on top of ₦2,400?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                No. The ₦2,400 monthly and ₦24,000 annual prices are flat, with local
                Paystack processing absorbed by Venda.
              </p>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  )
}
