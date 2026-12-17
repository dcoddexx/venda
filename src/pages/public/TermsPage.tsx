import { PublicLayout } from '../../components/layout/PublicLayout'

export function TermsPage() {
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Terms of Service
        </span>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900">
          Venda Terms of Service
        </h1>
        <p className="mt-2 text-xs text-gray-500">
          Effective Date: December 17, 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-gray-700">
          <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-indigo-950">
            <h2 className="text-sm font-bold">
              1. Direct Bank Transfers (No Escrow or Holding of Buyer Funds)
            </h2>
            <p className="mt-1 text-xs leading-relaxed">
              Venda is an order and invoice link software tool. Venda does not hold,
              custody, escrow, or guarantee buyer funds. All customer payments are
              transferred directly from the buyer to the vendor&apos;s designated bank
              account. Vendors are solely responsible for verifying receipt of funds
              and fulfilling orders.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              2. Acceptable Use
            </h2>
            <p className="mt-1.5">
              You may use Venda only for lawful commerce. You agree not to create
              fraudulent invoices, upload forged payment receipts, impersonate another
              business, or attempt to bypass access controls, rate limits, or database
              security policies.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              3. Pro Subscriptions &amp; Cancellation
            </h2>
            <p className="mt-1.5">
              Venda offers a Free tier (up to 5 invoices) and optional Pro plans billed
              via Paystack (Monthly at NGN 2,400, Annual at NGN 24,000, or a non-renewing
              30-Day Transfer Pass at NGN 2,400). You may cancel auto-renew at any time
              from Settings; Pro features remain active until the end of your current
              paid period.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              4. Limitation of Liability
            </h2>
            <p className="mt-1.5">
              To the maximum extent permitted by law, Venda is provided on an &quot;as
              is&quot; basis and shall not be liable for indirect, incidental, or
              consequential damages, disputed bank transfers, or delivery failures
              between buyers and vendors.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              5. Governing Law
            </h2>
            <p className="mt-1.5">
              These Terms are governed by and construed in accordance with the laws of
              the Federal Republic of Nigeria.
            </p>
          </section>
        </div>
      </article>
    </PublicLayout>
  )
}
