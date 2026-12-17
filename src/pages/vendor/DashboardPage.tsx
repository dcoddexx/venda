import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Receipt,
  Share2,
  TrendingUp,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { buildCheckoutUrl, formatNaira, formatShortDate } from '../../lib/format'
import type { Invoice, InvoiceStatus } from '../../types/database'
import { CreateInvoiceModal } from '../../components/invoices/CreateInvoiceModal'
import { CopySharePanel } from '../../components/invoices/CopySharePanel'
import { ReceiptReviewModal } from '../../components/invoices/ReceiptReviewModal'
import { UpgradeModal } from '../../components/invoices/UpgradeModal'
import { NoticeBanner } from '../../components/layout/NoticeBanner'

type TabFilter = 'all' | 'unpaid' | 'receipt_uploaded' | 'paid'

const STATUS_BADGES: Record<
  InvoiceStatus,
  { label: string; className: string }
> = {
  unpaid: {
    label: 'Unpaid',
    className: 'bg-gray-100 text-gray-700 border-gray-200',
  },
  receipt_uploaded: {
    label: 'Receipt Uploaded',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  paid: {
    label: 'Paid',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
}

export function DashboardPage() {
  const { user, profile, appSettings, refreshProfile, refreshSettings } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabFilter>('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [sharedInvoice, setSharedInvoice] = useState<Invoice | null>(null)
  const [reviewInvoice, setReviewInvoice] = useState<Invoice | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null)

  const userId = user?.id

  const fetchInvoices = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('invoices')
      .select('*, invoice_items(*), payment_proofs(*)')
      .eq('seller_id', userId)
      .order('created_at', { ascending: false })

    if (!error && data) {
      setInvoices(data as Invoice[])
    }
    setLoading(false)
  }, [userId])

  useEffect(() => {
    let active = true
    const run = async () => {
      if (!userId) {
        if (active) setLoading(false)
        return
      }
      await Promise.all([fetchInvoices(), refreshSettings()])
    }
    void run()
    return () => {
      active = false
    }
  }, [userId, fetchInvoices, refreshSettings])

  const targetInvoiceParam = searchParams.get('invoice')
  useEffect(() => {
    if (!targetInvoiceParam || loading || invoices.length === 0) return

    const match = invoices.find(
      (inv) => inv.short_code.toLowerCase() === targetInvoiceParam.trim().toLowerCase()
    )
    if (!match) return

    const timer = window.setTimeout(() => {
      setActiveTab('all')
      setHighlightedCode(match.short_code)
      const rowEl = document.querySelector(
        `[data-testid="invoice-row-${match.short_code}"]`
      )
      rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (
        match.status === 'receipt_uploaded' &&
        (match.payment_proofs?.length ?? 0) > 0
      ) {
        setReviewInvoice(match)
      }
      setSearchParams({}, { replace: true })
    }, 50)

    const clearTimer = window.setTimeout(() => {
      setHighlightedCode(null)
    }, 3500)

    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(clearTimer)
    }
  }, [targetInvoiceParam, loading, invoices, setSearchParams])

  const metrics = useMemo(() => {
    let totalPaid = 0
    let pendingReceipts = 0
    let unpaidOrders = 0

    for (const inv of invoices) {
      if (inv.status === 'paid') {
        totalPaid += Number(inv.total_amount ?? 0)
      } else if (inv.status === 'receipt_uploaded') {
        pendingReceipts += 1
      } else if (inv.status === 'unpaid') {
        unpaidOrders += 1
      }
    }
    return { totalPaid, pendingReceipts, unpaidOrders }
  }, [invoices])

  const filteredInvoices = useMemo(() => {
    if (activeTab === 'all') return invoices
    return invoices.filter((inv) => inv.status === activeTab)
  }, [invoices, activeTab])

  const handleOpenCreate = () => {
    const usedCount = Math.max(profile?.invoices_created ?? 0, invoices.length)
    if (
      profile?.plan_tier === 'free' &&
      usedCount >= appSettings.free_invoice_limit
    ) {
      setUpgradeOpen(true)
      return
    }
    setEditingInvoice(null)
    setCreateOpen(true)
  }

  const handleCopyRowLink = async (inv: Invoice) => {
    const url = buildCheckoutUrl(inv.short_code)
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const input = document.createElement('input')
      input.value = url
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopiedId(inv.id)
    setTimeout(() => setCopiedId((prev) => (prev === inv.id ? null : prev)), 2000)
  }

  const buildRowWhatsAppHref = (inv: Invoice) => {
    const url = buildCheckoutUrl(inv.short_code)
    const message = [
      `Hello ${inv.customer_name},`,
      `Here is your order invoice from *${profile?.business_name || 'Venda Store'}* (#${inv.short_code}):`,
      `*Total Due: ${formatNaira(inv.total_amount)}*`,
      '',
      'View invoice, bank details & upload receipt here:',
      url,
    ].join('\n')
    return `https://wa.me/?text=${encodeURIComponent(message)}`
  }

  const handleConfirmPayment = async (invoice: Invoice) => {
    if (!user?.id) return
    const now = new Date().toISOString()

    const { error: invErr } = await supabase
      .from('invoices')
      .update({ status: 'paid' })
      .eq('id', invoice.id)
      .eq('seller_id', user.id)

    if (invErr) throw new Error(invErr.message)

    await supabase
      .from('payment_proofs')
      .update({ verified_at: now })
      .eq('invoice_id', invoice.id)
      .is('verified_at', null)

    await supabase.from('system_logs').insert({
      actor_id: user.id,
      action: 'payment_confirmed',
      entity_type: 'invoice',
      entity_id: invoice.id,
      metadata: {
        short_code: invoice.short_code,
        total_amount: invoice.total_amount,
      },
    })

    await fetchInvoices()
  }

  const tabs: Array<{ key: TabFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: invoices.length },
    { key: 'unpaid', label: 'Unpaid', count: metrics.unpaidOrders },
    {
      key: 'receipt_uploaded',
      label: 'Receipt Uploaded',
      count: metrics.pendingReceipts,
    },
    {
      key: 'paid',
      label: 'Paid',
      count: invoices.filter((i) => i.status === 'paid').length,
    },
  ]

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <NoticeBanner />
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            {profile?.business_name || 'Vendor Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Create checkout links, share in DMs, and verify bank transfer receipts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create Invoice
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div
          data-testid="kpi-total-revenue-card"
          className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Total Revenue Paid
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p
            data-testid="kpi-total-revenue"
            className="mt-3 text-2xl font-bold tabular-nums text-gray-900"
          >
            {formatNaira(metrics.totalPaid)}
          </p>
        </div>

        <div
          data-testid="kpi-pending-receipts-card"
          className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Pending Receipts
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p
            data-testid="kpi-pending-receipts"
            className="mt-3 text-2xl font-bold tabular-nums text-gray-900"
          >
            {metrics.pendingReceipts}
          </p>
        </div>

        <div
          data-testid="kpi-unpaid-orders-card"
          className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Unpaid Orders
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p
            data-testid="kpi-unpaid-orders"
            className="mt-3 text-2xl font-bold tabular-nums text-gray-900"
          >
            {metrics.unpaidOrders}
          </p>
        </div>
      </div>

      {/* Universal Copy & Share Panel */}
      {sharedInvoice && (
        <div className="mt-6">
          <CopySharePanel
            invoice={sharedInvoice}
            businessName={profile?.business_name}
            onClose={() => setSharedInvoice(null)}
          />
        </div>
      )}

      {/* Filter Tabs */}
      <div className="mt-8 flex gap-2 overflow-x-auto border-b border-gray-200 pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  active ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Invoices List */}
      <div className="mt-5">
        {loading ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            Loading your invoices...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <FileText className="mx-auto h-9 w-9 text-gray-400" />
            <h3 className="mt-3 text-sm font-semibold text-gray-900">
              No invoices in this view
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Tap &ldquo;Create Invoice&rdquo; to generate a payment link for your next customer.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredInvoices.map((inv) => {
              const badge = STATUS_BADGES[inv.status] ?? STATUS_BADGES.unpaid
              const hasProof = (inv.payment_proofs?.length ?? 0) > 0
              const isEditable = inv.status === 'unpaid' && !hasProof
              const isUpdated = (inv.revision ?? 1) > 1 || Boolean(inv.last_edited_at)
              const checkoutUrl = buildCheckoutUrl(inv.short_code)

              return (
                <div
                  key={inv.id}
                  data-testid={`invoice-row-${inv.short_code}`}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-xs transition sm:flex-row sm:items-center sm:p-5 ${
                    highlightedCode === inv.short_code
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700">
                        #{inv.short_code}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {isUpdated && (
                        <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          Updated
                        </span>
                      )}
                      <span className="text-xs text-gray-400">
                        {formatShortDate(inv.created_at)}
                      </span>
                    </div>

                    <p className="mt-1.5 truncate text-base font-semibold text-gray-900">
                      {inv.customer_name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {inv.invoice_items?.length ?? 0} item(s)
                      {inv.customer_phone ? ` • ${inv.customer_phone}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-lg font-bold tabular-nums text-gray-900">
                        {formatNaira(inv.total_amount)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyRowLink(inv)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        aria-label={`Copy link for ${inv.short_code}`}
                      >
                        {copiedId === inv.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Link
                          </>
                        )}
                      </button>

                      <a
                        href={buildRowWhatsAppHref(inv)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        aria-label={`WhatsApp share ${inv.short_code}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>

                      <a
                        href={checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        aria-label={`Open link for ${inv.short_code}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </a>

                      <button
                        type="button"
                        disabled={!isEditable}
                        title={
                          isEditable
                            ? 'Edit unpaid invoice'
                            : 'Locked after receipt upload or payment'
                        }
                        onClick={() => {
                          setEditingInvoice(inv)
                          setCreateOpen(true)
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-45"
                        aria-label={`Edit invoice ${inv.short_code}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => setSharedInvoice(inv)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Share
                      </button>

                      {hasProof && (
                        <button
                          type="button"
                          onClick={() => setReviewInvoice(inv)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${
                            inv.status === 'paid'
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-amber-500 hover:bg-amber-600'
                          }`}
                        >
                          {inv.status === 'paid' ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Receipt
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Review Receipt
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      {user && (
        <CreateInvoiceModal
          key={editingInvoice?.id ?? (createOpen ? 'new' : 'closed')}
          open={createOpen}
          sellerId={user.id}
          appSettings={appSettings}
          editingInvoice={editingInvoice}
          onClose={() => {
            setCreateOpen(false)
            setEditingInvoice(null)
          }}
          onCreated={async (savedInvoice) => {
            setSharedInvoice(savedInvoice)
            setEditingInvoice(null)
            await Promise.all([fetchInvoices(), refreshProfile()])
          }}
        />
      )}

      <UpgradeModal
        open={upgradeOpen}
        limit={appSettings.free_invoice_limit}
        onClose={() => setUpgradeOpen(false)}
      />

      <ReceiptReviewModal
        invoice={reviewInvoice}
        onClose={() => setReviewInvoice(null)}
        onConfirmPayment={handleConfirmPayment}
      />
    </div>
  )
}
