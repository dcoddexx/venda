import { PublicLayout } from '../../components/layout/PublicLayout'

export function PrivacyPage() {
  const supportEmail =
    (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ||
    'privacy@venda.ng'

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Privacy Policy (NDPA 2023)
        </span>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900">
          Venda Privacy Notice
        </h1>
        <p className="mt-2 text-xs text-gray-500">
          Effective Date: December 17, 2026
        </p>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Notice: This privacy policy is structured around the Nigeria Data Protection
          Act (NDPA) 2023 and should be reviewed by qualified Nigerian legal counsel or
          your designated Data Protection Officer (DPO) prior to live commercial launch.
        </div>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-gray-700">
          <section>
            <h2 className="text-base font-bold text-gray-900">
              1. Data Controller &amp; DPO Contact (NDPA Sections 27 &amp; 32)
            </h2>
            <p className="mt-1.5">
              Venda operates the Venda order and invoice link platform as Data Controller
              for vendor account records. For privacy inquiries or Data Protection Officer
              (DPO) requests under Section 32 of the Nigeria Data Protection Act 2023,
              contact: <span className="font-semibold">{supportEmail}</span>.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              2. Categories of Personal Data Collected
            </h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>
                <strong>Vendor Account &amp; Payout Data:</strong> email address,
                business name, WhatsApp phone number, store logo, bank name, 10-digit
                NUBAN account number, and account name.
              </li>
              <li>
                <strong>Order &amp; Checkout Data:</strong> customer name, optional
                customer phone/handle, itemized order descriptions, Naira totals,
                transfer sender name, and uploaded bank transfer receipt screenshots.
              </li>
              <li>
                <strong>Subscription &amp; Technical Logs:</strong> Paystack billing
                references and plan status (Venda never stores raw card numbers), plus
                audit logs for security and dispute resolution.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              3. Lawful Bases for Processing (NDPA Section 25)
            </h2>
            <p className="mt-1.5">
              We process personal data under Section 25 of the NDPA 2023 on the basis of:
              (a) performance of a contract to provide invoice generation, receipt
              verification, and Pro subscription services; (b) legitimate interests in
              preventing fraud, enforcing rate limits, and maintaining audit logs; and
              (c) compliance with applicable Nigerian legal obligations.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              4. Recipients &amp; Cross-Border Processors (NDPA Section 41)
            </h2>
            <p className="mt-1.5">
              We use trusted infrastructure processors solely to operate Venda:
              Supabase (database, authentication, and file storage), Vercel (web
              application hosting), and Paystack (Pro subscription payment processing).
              Where cross-border transfers occur, Venda relies on appropriate safeguards
              and processor data protection commitments aligned with Section 41 of the
              NDPA 2023.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              5. Retention &amp; Security Measures (NDPA Section 39)
            </h2>
            <p className="mt-1.5">
              Vendor profiles and invoice records are retained for as long as the vendor
              account remains active or as required for accounting and dispute
              resolution. We implement Row-Level Security (RLS), TLS encryption in
              transit, and server-side signature verification to protect personal data in
              accordance with Section 39 of the NDPA 2023.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              6. Personal Data Breach Notification (NDPA Section 40)
            </h2>
            <p className="mt-1.5">
              In the event of a personal data breach likely to result in a risk to the
              rights and freedoms of individuals, Venda will notify the Nigeria Data
              Protection Commission (NDPC) within 72 hours of becoming aware of the breach
              and notify affected data subjects where required under Section 40 of the
              NDPA 2023.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              7. Your Rights Under Part VI (NDPA Sections 34 to 38)
            </h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>
                <strong>Right of Access &amp; Rectification (Section 34(1)):</strong>{' '}
                request confirmation and copies of your personal data, or correct
                inaccurate details.
              </li>
              <li>
                <strong>Right to Erasure (Section 34(2)):</strong> request deletion of
                your personal data where no longer necessary for lawful purposes.
              </li>
              <li>
                <strong>Right to Withdraw Consent (Section 35):</strong> withdraw
                consent at any time where processing is based on consent.
              </li>
              <li>
                <strong>Right to Object (Section 36):</strong> object to processing
                based on legitimate interests.
              </li>
              <li>
                <strong>Automated Decision-Making (Section 37):</strong> right not to
                be subject to decisions based solely on automated processing producing
                legal or similarly significant effects.
              </li>
              <li>
                <strong>Data Portability (Section 38):</strong> receive your structured
                data in a commonly used machine-readable format.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-gray-900">
              8. Right to Lodge a Complaint (NDPA Section 46)
            </h2>
            <p className="mt-1.5">
              If you believe your data protection rights have been infringed, you have the
              right to lodge a complaint with the Nigeria Data Protection Commission
              (NDPC) pursuant to Section 46 of the NDPA 2023.
            </p>
          </section>
        </div>
      </article>
    </PublicLayout>
  )
}
