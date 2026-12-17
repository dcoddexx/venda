import { useState, type FormEvent } from 'react'
import { CheckCircle2, CreditCard } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateTime, formatNaira } from '../../lib/format'
import type { AppSettings, SubscriptionPayment } from '../../types/database'

interface AdminBillingTabProps {
  adminId: string | undefined
  appSettings: AppSettings
  payments: SubscriptionPayment[]
  onReload: () => Promise<void>
  onRefreshSettings: () => Promise<void>
}

export function AdminBillingTab({
  adminId,
  appSettings,
  payments,
  onReload,
  onRefreshSettings,
}: AdminBillingTabProps) {
  const [monthlyPrice, setMonthlyPrice] = useState(
    String(appSettings.pro_monthly_price_ngn ?? 2400)
  )
  const [annualPrice, setAnnualPrice] = useState(
    String(appSettings.pro_annual_price_ngn ?? 24000)
  )
  const [passPrice, setPassPrice] = useState(
    String(appSettings.pro_one_time_pass_price_ngn ?? 2400)
  )
  const [monthlyPlanCode, setMonthlyPlanCode] = useState(
    appSettings.paystack_monthly_plan_code ?? ''
  )
  const [annualPlanCode, setAnnualPlanCode] = useState(
    appSettings.paystack_annual_plan_code ?? ''
  )
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    setError(null)
    setSaving(true)

    try {
      const { error: updateErr } = await supabase
        .from('app_settings')
        .update({
          pro_monthly_price_ngn: Math.max(100, Math.floor(Number(monthlyPrice) || 2400)),
          pro_annual_price_ngn: Math.max(100, Math.floor(Number(annualPrice) || 24000)),
          pro_one_time_pass_price_ngn: Math.max(100, Math.floor(Number(passPrice) || 2400)),
          paystack_monthly_plan_code: monthlyPlanCode.trim() || null,
          paystack_annual_plan_code: annualPlanCode.trim() || null,
        })
        .eq('id', 1)

      if (updateErr) throw new Error(updateErr.message)

      if (adminId) {
        await supabase.from('system_logs').insert({
          actor_id: adminId,
          action: 'billing_settings_updated',
          entity_type: 'app_settings',
          entity_id: '1',
          metadata: {
            pro_monthly_price_ngn: Number(monthlyPrice),
            pro_annual_price_ngn: Number(annualPrice),
          },
        })
      }

      await Promise.all([onRefreshSettings(), onReload()])
      setMsg('Paystack billing configuration saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save billing settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs"
      >
        <div className="mb-4 flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-gray-900">
            Paystack Pro Pricing &amp; Plan Codes
          </h2>
        </div>

        {msg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {msg}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="bill-monthly-price"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Pro Monthly Price (NGN)
            </label>
            <input
              id="bill-monthly-price"
              type="number"
              min={100}
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="bill-annual-price"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Pro Annual Price (NGN)
            </label>
            <input
              id="bill-annual-price"
              type="number"
              min={100}
              value={annualPrice}
              onChange={(e) => setAnnualPrice(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="bill-pass-price"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              30-Day Transfer Pass (NGN)
            </label>
            <input
              id="bill-pass-price"
              type="number"
              min={100}
              value={passPrice}
              onChange={(e) => setPassPrice(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="bill-monthly-plan"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Paystack Monthly Plan Code (PLN_...)
            </label>
            <input
              id="bill-monthly-plan"
              type="text"
              value={monthlyPlanCode}
              onChange={(e) => setMonthlyPlanCode(e.target.value)}
              placeholder="PLN_xxxxxxxxx"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="bill-annual-plan"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Paystack Annual Plan Code (PLN_...)
            </label>
            <input
              id="bill-annual-plan"
              type="text"
              value={annualPlanCode}
              onChange={(e) => setAnnualPlanCode(e.target.value)}
              placeholder="PLN_yyyyyyyyy"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Billing Settings'}
        </button>
      </form>

      {/* Subscription Payments Ledger */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="border-b border-gray-200 p-4 sm:p-5">
          <h2 className="text-base font-bold text-gray-900">
            Subscription Payments Ledger ({payments.length})
          </h2>
        </div>

        {payments.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No Pro subscription payments recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Cycle</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-gray-800">
                      {p.paystack_reference || p.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-700">
                      {p.billing_cycle || p.event_type}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-gray-900">
                      {formatNaira(p.amount_kobo / 100)}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {p.channel || 'paystack'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">
                      {formatDateTime(p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
