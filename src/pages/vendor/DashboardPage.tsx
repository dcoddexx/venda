import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  FileText,
  MessageCircle,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  TrendingUp,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import {
  buildCheckoutUrl,
  formatNaira,
  formatShortDate,
  sanitizePostgrestSearch,
} from '../../lib/format'
import type { Invoice, InvoiceStatus } from '../../types/database'
import { CreateInvoiceModal } from '../../components/invoices/CreateInvoiceModal'
import { CopySharePanel } from '../../components/invoices/CopySharePanel'
import { ReceiptReviewModal } from '../../components/invoices/ReceiptReviewModal'
import { UpgradeModal } from '../../components/invoices/UpgradeModal'
import { CancelInvoiceModal } from '../../components/invoices/CancelInvoiceModal'
import { InvoiceRowMenu } from '../../components/invoices/InvoiceRowMenu'
import { NoticeBanner } from '../../components/layout/NoticeBanner'

type TabFilter = 'all' | 'unpaid' | 'receipt_uploaded' | 'paid' | 'cancelled'

const PAGE_SIZE = 20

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

interface DashboardKpis {
  totalPaid: number
  allCount: number
  unpaidCount: number
  pendingReceiptsCount: number
  paidCount: number
  cancelledCount: number
}

const EMPTY_KPIS: DashboardKpis = {
  totalPaid: 0,
  allCount: 0,
  unpaidCount: 0,
  pendingReceiptsCount: 0,
  paidCount: 0,
  cancelledCount: 0,
}

export function DashboardPage() {
  const { user, profile, appSettings, refreshProfile, refreshSettings } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [totalMatched, setTotalMatched] = useState(0)
  const [kpis, setKpis] = useState<DashboardKpis>(EMPTY_KPIS)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<TabFilter>('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [sharedInvoice, setSharedInvoice] = useState<Invoice | null>(null)
  const [reviewInvoice, setReviewInvoice] = useState<Invoice | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [highlightedCode, setHighlightedCode] = useState<string | null>(null)

  const userId = user?.id

  // 300ms debounce on search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const cleaned = sanitizePostgrestSearch(searchInput)
      setDebouncedSearch((prev) => {
        if (prev !== cleaned) {
          setPage(1)
        }
        return cleaned
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const fetchKpis = useCallback(async () => {
    if (!userId) return

    const [
      allRes,
      unpaidRes,
      pendingRes,
      paidCountRes,
      cancelledRes,
      paidTotalsRes,
    ] = await Promise.all([
      supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', userId),
      supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', userId)
        .eq('status', 'unpaid'),
      supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', userId)
        .eq('status', 'receipt_uploaded'),
      supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', userId)
        .eq('status', 'paid'),
      supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', userId)
        .eq('status', 'cancelled'),
      supabase
        .from('invoices')
        .select('total_amount')
        .eq('seller_id', userId)
        .eq('status', 'paid'),
    ])

    const totalPaid = (paidTotalsRes.data ?? []).reduce(
      (sum, row) => sum + Number((row as { total_amount: number }).total_amount ?? 0),
      0
    )

    setKpis({
      totalPaid,
      allCount: allRes.count ?? 0,
      unpaidCount: unpaidRes.count ?? 0,
      pendingReceiptsCount: pendingRes.count ?? 0,
      paidCount: paidCountRes.count ?? 0,
      cancelledCount: cancelledRes.count ?? 0,
    })
  }, [userId])

  const fetchInvoices = useCallback(async () => {
    if (!userId) return
    setFetchError(null)

    const from = (page - 1) * PAGE_SIZE
    const to = from + PAGE_SIZE - 1

    let query = supabase
      .from('invoices')
      .select('*, invoice_items(*), payment_proofs(*)', { count: 'exact' })
      .eq('seller_id', userId)

    if (activeTab !== 'all') {
      query = query.eq('status', activeTab)
    }

    if (debouncedSearch.length > 0) {
      query = query.or(
        `short_code.ilike.%${debouncedSearch}%,customer_name.ilike.%${debouncedSearch}%`
      )
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      setFetchError(error.message || 'Unable to load invoices. Please try again.')
      setLoading(false)
      return
    }

    setInvoices((data as Invoice[]) ?? [])
    setTotalMatched(count ?? 0)
    setLoading(false)
  }, [userId, page, activeTab, debouncedSearch])

  const reloadDashboard = useCallback(async () => {
    if (!userId) return
    setRefreshing(true)
    try {
      await Promise.all([fetchInvoices(), fetchKpis(), refreshSettings()])
    } finally {
      setRefreshing(false)
    }
  }, [userId, fetchInvoices, fetchKpis, refreshSettings])

  useEffect(() => {
    let active = true
    const run = async () => {
      if (!userId) {
        if (active) setLoading(false)
        return
      }
      await Promise.all([fetchInvoices(), fetchKpis(), refreshSettings()])
    }
    void run()
    return () => {
      active = false
    }
  }, [userId, fetchInvoices, fetchKpis, refreshSettings])

  const targetInvoiceParam = searchParams.get('invoice')
  useEffect(() => {
    if (!targetInvoiceParam || !userId) return

    let cancelled = false
    const cleanTarget = targetInvoiceParam.trim()

    const focusInvoice = async () => {
      let match = invoices.find(
        (inv) => inv.short_code.toLowerCase() === cleanTarget.toLowerCase()
      )

      if (!match) {
        const { data } = await supabase
          .from('invoices')
          .select('*, invoice_items(*), payment_proofs(*)')
          .eq('seller_id', userId)
          .ilike('short_code', cleanTarget)
          .maybeSingle()

        if (data) {
          match = data as Invoice
          if (!cancelled) {
            setActiveTab('all')
            setSearchInput(match.short_code)
            setDebouncedSearch(match.short_code)
            setPage(1)
          }
        }
      }

      if (cancelled || !match) return

      setHighlightedCode(match.short_code)
      window.setTimeout(() => {
        const rowEl = document.querySelector(
          `[data-testid="invoice-row-${match!.short_code}"]`
        )
        rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 120)

      if (
        match.status === 'receipt_uploaded' &&
        (match.payment_proofs?.length ?? 0) > 0
      ) {
        setReviewInvoice(match)
      }
      setSearchParams({}, { replace: true })
    }

    void focusInvoice()

    const clearTimer = window.setTimeout(() => {
      setHighlightedCode(null)
    }, 3500)

    return () => {
      cancelled = true
      window.clearTimeout(clearTimer)
    }
  }, [targetInvoiceParam, userId, invoices, setSearchParams])

  const handleTabChange = (nextTab: TabFilter) => {
    setActiveTab(nextTab)
    setPage(1)
  }

  const handleOpenCreate = () => {
    const usedCount = Math.max(profile?.invoices_created ?? 0, kpis.allCount)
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

    await reloadDashboard()
  }

  const handleCancelInvoice = async (invoice: Invoice) => {
    const { error } = await supabase.rpc('cancel_invoice', {
      p_invoice_id: invoice.id,
    })

    if (error) {
      throw new Error(error.message)
    }

    await reloadDashboard()
  }

  const tabs: Array<{ key: TabFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: kpis.allCount },
    { key: 'unpaid', label: 'Unpaid', count: kpis.unpaidCount },
    {
      key: 'receipt_uploaded',
      label: 'Receipt Uploaded',
      count: kpis.pendingReceiptsCount,
    },
    { key: 'paid', label: 'Paid', count: kpis.paidCount },
    { key: 'cancelled', label: 'Cancelled', count: kpis.cancelledCount },
  ]

  const totalPages = Math.max(1, Math.ceil(totalMatched / PAGE_SIZE))
  const rangeStart = totalMatched === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(totalMatched, page * PAGE_SIZE)
  const hasFilterOrSearch = activeTab !== 'all' || debouncedSearch.length > 0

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

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void reloadDashboard()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-2xs transition hover:bg-gray-50 disabled:opacity-60"
            aria-label="Refresh invoices"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            Create Invoice
          </button>
        </div>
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
            {formatNaira(kpis.totalPaid)}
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
            {kpis.pendingReceiptsCount}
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
            {kpis.unpaidCount}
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

      {/* Search + Filter Chips */}
      <div className="mt-8 flex flex-col gap-3 border-b border-gray-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex touch-pan-x gap-2 overflow-x-auto pb-1 lg:pb-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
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

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search #code or customer..."
            aria-label="Search invoices by short code or customer name"
            className="w-full rounded-xl border border-gray-300 bg-white py-2 pr-3 pl-9 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
          />
        </div>
      </div>

      {/* Invoices List */}
      <div className="mt-5">
        {loading ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            Loading your invoices...
          </div>
        ) : fetchError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-600" />
            <h3 className="mt-3 text-sm font-bold text-gray-900">
              Could not load invoices
            </h3>
            <p className="mt-1 text-xs text-red-700">{fetchError}</p>
            <button
              type="button"
              onClick={() => void reloadDashboard()}
              className="mt-4 inline-flex min-h-[38px] items-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Try Again
            </button>
          </div>
        ) : invoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <FileText className="mx-auto h-9 w-9 text-gray-400" />
            <h3 className="mt-3 text-sm font-semibold text-gray-900">
              {hasFilterOrSearch
                ? 'No invoices match your filter'
                : 'No invoices created yet'}
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              {hasFilterOrSearch
                ? 'Try clearing your search or switching status filters.'
                : 'Tap "Create Invoice" to generate a payment link for your next customer.'}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {invoices.map((inv) => {
                const badge = STATUS_BADGES[inv.status] ?? STATUS_BADGES.unpaid
                const hasProof = (inv.payment_proofs?.length ?? 0) > 0
                const isEditable = inv.status === 'unpaid' && !hasProof
                const isCancellable = inv.status === 'unpaid' && !hasProof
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
                        {inv.customer_phone ? ` - ${inv.customer_phone}` : ''}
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

                        <InvoiceRowMenu
                          invoice={inv}
                          checkoutUrl={checkoutUrl}
                          isEditable={isEditable}
                          isCancellable={isCancellable}
                          onEdit={() => {
                            setEditingInvoice(inv)
                            setCreateOpen(true)
                          }}
                          onShare={() => setSharedInvoice(inv)}
                          onCancel={() => setCancelTarget(inv)}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Pagination Bar */}
            <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-xs text-gray-600 sm:flex-row">
              <span data-testid="pagination-summary">
                Showing {rangeStart}-{rangeEnd} of {totalMatched}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <span className="px-2 font-mono font-semibold text-gray-800">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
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
            await Promise.all([reloadDashboard(), refreshProfile()])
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

      <CancelInvoiceModal
        invoice={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirmCancel={handleCancelInvoice}
      />
    </div>
  )
}
