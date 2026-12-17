import { Link } from 'react-router-dom'
import { CheckCircle2, Landmark, MessageCircle, ShieldCheck } from 'lucide-react'
import { PublicLayout } from '../../components/layout/PublicLayout'

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          About Venda
        </span>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
          Built for how Nigerian social vendors actually sell
        </h1>
        <p className="mt-4 text-base leading-relaxed text-gray-600">
          Millions of orders happen every day inside WhatsApp chats, Instagram DMs, and
          Facebook comments. Yet sellers still type totals manually, send account numbers
          as plain text, and lose track of transfer screenshots across dozens of chats.
        </p>
        <p className="mt-3 text-base leading-relaxed text-gray-600">
          Venda gives every social vendor a lightweight, mobile-first order link generator.
          Create an itemized Naira (₦) invoice in seconds, share it in any DM, let buyers
          copy your bank details in one tap, and verify uploaded receipts in one clean
          dashboard.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
            <MessageCircle className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-3 text-sm font-bold text-gray-900">
              DM-Native Workflow
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              Pre-formatted WhatsApp summaries and clean /i/shortCode links designed for
              Instagram and Facebook DMs.
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
            <Landmark className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 text-sm font-bold text-gray-900">
              Direct Bank Transfers
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              Venda never holds or escrows buyer funds. Transfers go straight from the
              buyer to your Nigerian bank account.
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
            <ShieldCheck className="h-6 w-6 text-amber-500" />
            <h2 className="mt-3 text-sm font-bold text-gray-900">
              Transparent Order Records
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
              Unpaid edits show an Updated badge and lock automatically once a receipt is
              uploaded or confirmed.
            </p>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-indigo-200 bg-indigo-50 p-6 sm:flex sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold text-indigo-950">
              <CheckCircle2 className="h-4 w-4 text-indigo-600" />
              Ready to try Venda for your store?
            </p>
            <p className="mt-1 text-xs text-indigo-800">
              Start free with up to 5 invoices, no card required.
            </p>
          </div>
          <Link
            to="/register"
            className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 sm:mt-0"
          >
            Create Free Account
          </Link>
        </div>
      </div>
    </PublicLayout>
  )
}
