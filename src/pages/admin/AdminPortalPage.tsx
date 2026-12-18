import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  Bell,
  CheckCircle2,
  CreditCard,
  LifeBuoy,
  Mail,
  Megaphone,
  MessageSquare,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Users,
  Webhook,
  X,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { formatDateTime, formatNaira } from '../../lib/format'
import type {
  AdminNotification,
  AdminNotificationCategory,
  Invoice,
  Notice,
  NotificationTemplate,
  Profile,
  SubscriptionPayment,
  SupportTicket,
  SystemLog,
} from '../../types/database'
import { AdminNotificationsTab } from '../../components/admin/AdminNotificationsTab'
import { AdminNoticesTab } from '../../components/admin/AdminNoticesTab'
import { AdminSupportTab } from '../../components/admin/AdminSupportTab'
import { AdminBillingTab } from '../../components/admin/AdminBillingTab'

type AdminTab =
  | 'overview'
  | 'users'
  | 'billing'
  | 'notifications'
  | 'notices'
  | 'support'
  | 'logs'
  | 'webhooks'

let adminPortalChannelSeq = 0

function normalizeTabParam(raw: string | null): AdminTab | null {
  if (!raw) return null
  if (raw === 'vendors') return 'users'
  const valid: AdminTab[] = [
    'overview',
    'users',
    'billing',
    'notifications',
    'notices',
    'support',
    'logs',
    'webhooks',
  ]
  return valid.includes(raw as AdminTab) ? (raw as AdminTab) : null
}

export function AdminPortalPage() {
  const { user, appSettings, refreshSettings } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [manualTab, setManualTab] = useState<AdminTab>('overview')

  const tabFromUrl = normalizeTabParam(searchParams.get('tab'))
  const ticketFromUrl = searchParams.get('ticket')
  const activeTab = tabFromUrl ?? manualTab

  const [vendors, setVendors] = useState<Profile[]>([])
  const [allInvoices, setAllInvoices] = useState<
    Pick<Invoice, 'id' | 'status' | 'total_amount'>[]
  >([])
  const [logs, setLogs] = useState<SystemLog[]>([])
  const [templates, setTemplates] = useState<NotificationTemplate[]>([])
  const [notices, setNotices] = useState<Notice[]>([])
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [adminAlerts, setAdminAlerts] = useState<AdminNotification[]>([])
  const [subPayments, setSubPayments] = useState<SubscriptionPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [showMfaReminder, setShowMfaReminder] = useState(false)

  // Global settings form (null means use live appSettings)
  const [vatRateDraft, setVatRateDraft] = useState<string | null>(null)
  const [freeLimitDraft, setFreeLimitDraft] = useState<string | null>(null)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null)

  const vatRate = vatRateDraft ?? String(appSettings.vat_rate)
  const freeLimit = freeLimitDraft ?? String(appSettings.free_invoice_limit)

  // User search
  const [searchQuery, setSearchQuery] = useState('')
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)

  const loadAdminData = useCallback(async () => {
    try {
      const [
        profilesRes,
        invoicesRes,
        logsRes,
        templatesRes,
        noticesRes,
        ticketsRes,
        alertsRes,
        paymentsRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('business_name', { ascending: true }),
        supabase.from('invoices').select('id, status, total_amount'),
        supabase
          .from('system_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('notification_templates')
          .select('*')
          .order('event_key', { ascending: true }),
        supabase
          .from('notices')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('support_tickets')
          .select('*')
          .order('updated_at', { ascending: false }),
        supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('subscription_payments')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
      ])

      if (profilesRes.data) setVendors(profilesRes.data as Profile[])
      if (invoicesRes.data) {
        setAllInvoices(
          invoicesRes.data as Pick<Invoice, 'id' | 'status' | 'total_amount'>[]
        )
      }
      if (logsRes.data) setLogs(logsRes.data as SystemLog[])
      if (templatesRes.data) setTemplates(templatesRes.data as NotificationTemplate[])
      if (noticesRes.data) setNotices(noticesRes.data as Notice[])
      if (ticketsRes.data) setTickets(ticketsRes.data as SupportTicket[])
      if (alertsRes.data) setAdminAlerts(alertsRes.data as AdminNotification[])
      if (paymentsRes.data) setSubPayments(paymentsRes.data as SubscriptionPayment[])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      await loadAdminData()
      try {
        const dismissed = sessionStorage.getItem('venda_dismiss_admin_mfa_banner')
        if (!dismissed) {
          const { data: factors } = await supabase.auth.mfa.listFactors()
          const verified = (factors?.totp ?? []).some((f) => f.status === 'verified')
          if (!cancelled && !verified) {
            setShowMfaReminder(true)
          }
        }
      } catch {
        // ignore MFA check errors
      }
    }
    void run()

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      const instanceId = `${++adminPortalChannelSeq}-${crypto.randomUUID()}`
      channel = supabase
        .channel(`admin-portal-live-${instanceId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'admin_notifications' },
          (payload) => {
            if (cancelled) return
            if (payload.eventType === 'INSERT') {
              const next = payload.new as AdminNotification
              setAdminAlerts((prev) => {
                if (prev.some((a) => a.id === next.id)) return prev
                return [next, ...prev].slice(0, 100)
              })
            } else if (payload.eventType === 'UPDATE') {
              const updated = payload.new as AdminNotification
              setAdminAlerts((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              )
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'support_tickets' },
          () => {
            if (!cancelled) {
              void loadAdminData()
            }
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('AdminPortalPage Realtime subscription error:', err)
    }

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [loadAdminData])

  const clearCategoryAlerts = useCallback(
    async (category: AdminNotificationCategory) => {
      setAdminAlerts((prev) =>
        prev.map((a) =>
          a.category === category && !a.is_read ? { ...a, is_read: true } : a
        )
      )
      await supabase.rpc('mark_admin_category_notifications_read', {
        p_category: category,
      })
    },
    []
  )

  const handleSelectTab = (tabKey: AdminTab) => {
    setManualTab(tabKey)
    if (searchParams.get('tab') || searchParams.get('ticket')) {
      setSearchParams({}, { replace: true })
    }
    if (tabKey === 'support') {
      void clearCategoryAlerts('support')
    } else if (tabKey === 'users') {
      void clearCategoryAlerts('vendors')
    } else if (tabKey === 'billing') {
      void clearCategoryAlerts('billing')
    } else if (tabKey === 'logs') {
      void clearCategoryAlerts('security')
      void clearCategoryAlerts('system')
    }
  }

  const kpis = useMemo(() => {
    const totalVendors = vendors.length
    const onlineVendors = vendors.filter((v) => v.is_online).length
    const proVendors = vendors.filter((v) => v.plan_tier === 'pro').length
    const paidGmv = allInvoices
      .filter((i) => i.status === 'paid')
      .reduce((sum, i) => sum + Number(i.total_amount ?? 0), 0)

    return {
      totalVendors,
      onlineVendors,
      proVendors,
      totalInvoices: allInvoices.length,
      paidGmv,
    }
  }, [vendors, allInvoices])

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return vendors
    return vendors.filter(
      (v) =>
        (v.business_name ?? '').toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q) ||
        (v.whatsapp_number ?? '').toLowerCase().includes(q)
    )
  }, [vendors, searchQuery])

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault()
    setSettingsMsg(null)
    setSavingSettings(true)

    try {
      const nextVat = Number(vatRate)
      const nextLimit = Math.max(1, Math.floor(Number(freeLimit)))

      const { error } = await supabase
        .from('app_settings')
        .update({
          vat_rate: nextVat,
          free_invoice_limit: nextLimit,
        })
        .eq('id', 1)

      if (error) throw new Error(error.message)

      if (user?.id) {
        await supabase.from('system_logs').insert({
          actor_id: user.id,
          action: 'app_settings_updated',
          entity_type: 'app_settings',
          entity_id: '1',
          metadata: { vat_rate: nextVat, free_invoice_limit: nextLimit },
        })
      }

      await Promise.all([refreshSettings(), loadAdminData()])
      setSettingsMsg('Global settings updated.')
    } finally {
      setSavingSettings(false)
    }
  }

  const togglePlanTier = async (vendor: Profile) => {
    setUpdatingUserId(vendor.id)
    const nextTier = vendor.plan_tier === 'free' ? 'pro' : 'free'
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ plan_tier: nextTier })
        .eq('id', vendor.id)

      if (!error) {
        setVendors((prev) =>
          prev.map((v) => (v.id === vendor.id ? { ...v, plan_tier: nextTier } : v))
        )
        if (user?.id) {
          await supabase.from('system_logs').insert({
            actor_id: user.id,
            action: 'vendor_plan_changed',
            entity_type: 'profile',
            entity_id: vendor.id,
            metadata: { email: vendor.email, plan_tier: nextTier },
          })
        }
      }
    } finally {
      setUpdatingUserId(null)
    }
  }

  const toggleRole = async (vendor: Profile) => {
    if (vendor.id === user?.id) return
    setUpdatingUserId(vendor.id)
    const nextRole = vendor.role === 'admin' ? 'vendor' : 'admin'
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: nextRole })
        .eq('id', vendor.id)

      if (!error) {
        setVendors((prev) =>
          prev.map((v) => (v.id === vendor.id ? { ...v, role: nextRole } : v))
        )
        if (user?.id) {
          await supabase.from('system_logs').insert({
            actor_id: user.id,
            action: 'user_role_changed',
            entity_type: 'profile',
            entity_id: vendor.id,
            metadata: { email: vendor.email, role: nextRole },
          })
        }
      }
    } finally {
      setUpdatingUserId(null)
    }
  }

  const unreadSupportCount = adminAlerts.filter(
    (a) => !a.is_read && a.category === 'support'
  ).length
  const openTicketsCount = tickets.filter((t) => t.status === 'open').length
  const unreadVendorCount = adminAlerts.filter(
    (a) => !a.is_read && a.category === 'vendors'
  ).length
  const unreadBillingCount = adminAlerts.filter(
    (a) => !a.is_read && a.category === 'billing'
  ).length
  const unreadLogsCount = adminAlerts.filter(
    (a) => !a.is_read && (a.category === 'security' || a.category === 'system')
  ).length

  const tabs: Array<{
    key: AdminTab
    label: string
    icon: typeof Settings2
    unreadCount?: number
    mutedCount?: number
  }> = [
    { key: 'overview', label: 'Overview & Settings', icon: Settings2 },
    {
      key: 'users',
      label: 'User Management',
      icon: Users,
      unreadCount: unreadVendorCount,
    },
    {
      key: 'billing',
      label: 'Billing',
      icon: CreditCard,
      unreadCount: unreadBillingCount,
    },
    { key: 'notifications', label: 'Notifications', icon: Bell },
    { key: 'notices', label: 'Notices', icon: Megaphone },
    {
      key: 'support',
      label: 'Support Inbox',
      icon: LifeBuoy,
      unreadCount: unreadSupportCount,
      mutedCount: openTicketsCount,
    },
    {
      key: 'logs',
      label: 'System Audit Logs',
      icon: Activity,
      unreadCount: unreadLogsCount,
    },
    { key: 'webhooks', label: 'Notification Webhooks', icon: Webhook },
  ]

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {showMfaReminder && (
        <div
          data-testid="admin-mfa-reminder"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Security Tip:</strong> Enable Two-Factor Authentication (2FA) on your
              admin account to protect platform settings and billing controls.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/settings"
              className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
            >
              Enable 2FA in Settings
            </Link>
            <button
              type="button"
              aria-label="Dismiss 2FA reminder"
              onClick={() => {
                setShowMfaReminder(false)
                try {
                  sessionStorage.setItem('venda_dismiss_admin_mfa_banner', '1')
                } catch {
                  // ignore
                }
              }}
              className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Venda Admin Portal
          </h1>
          <p className="text-sm text-gray-500">
            Platform configuration, vendor tier management, and audit trail.
          </p>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex touch-pan-x gap-2 overflow-x-auto border-b border-gray-200 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.key
          const unread = tab.unreadCount ?? 0
          const muted = tab.mutedCount ?? 0
          return (
            <button
              key={tab.key}
              type="button"
              data-testid={`admin-tab-${tab.key}`}
              onClick={() => handleSelectTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {unread > 0 ? (
                <span
                  data-testid={`admin-tab-badge-${tab.key}`}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  {unread}
                </span>
              ) : muted > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {muted}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Loading platform data...
        </div>
      ) : (
        <div className="mt-6">
          {/* TAB 1: Overview & Global Settings */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Total Vendors
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {kpis.totalVendors}
                  </p>
                  <p className="mt-1 text-xs text-emerald-600">
                    {kpis.onlineVendors} online now
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Pro Vendors
                  </p>
                  <p className="mt-2 text-2xl font-bold text-indigo-600">
                    {kpis.proVendors}
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Total Invoices
                  </p>
                  <p className="mt-2 text-2xl font-bold text-gray-900">
                    {kpis.totalInvoices}
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Verified Paid GMV
                  </p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600">
                    {formatNaira(kpis.paidGmv)}
                  </p>
                </div>
              </div>

              <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-gray-900">
                  Global Platform Settings
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Changes apply immediately to all new invoices and free-tier enforcement.
                </p>

                {settingsMsg && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {settingsMsg}
                  </div>
                )}

                <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-vat"
                        className="mb-1.5 block text-xs font-semibold text-gray-700"
                      >
                        VAT Rate (%)
                      </label>
                      <input
                        id="admin-vat"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        required
                        value={vatRate}
                        onChange={(e) => setVatRateDraft(e.target.value)}
                        className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-limit"
                        className="mb-1.5 block text-xs font-semibold text-gray-700"
                      >
                        Free Invoice Limit
                      </label>
                      <input
                        id="admin-limit"
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={freeLimit}
                        onChange={(e) => setFreeLimitDraft(e.target.value)}
                        className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {savingSettings ? 'Saving...' : 'Save Global Settings'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 2: User Management */}
          {activeTab === 'users' && (
            <div className="rounded-2xl border border-gray-200 bg-white shadow-xs">
              <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-gray-900">
                  Registered Vendors ({filteredVendors.length})
                </h2>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search store name, email, phone..."
                    className="w-full rounded-xl border border-gray-300 py-2 pr-3 pl-9 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Invoices</th>
                      <th className="px-4 py-3">Plan Tier</th>
                      <th className="px-4 py-3">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-gray-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-gray-900">
                            {v.business_name || 'Not onboarded'}
                          </p>
                          <p className="text-xs text-gray-500">{v.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              v.is_online ? 'text-emerald-600' : 'text-gray-400'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                v.is_online ? 'bg-emerald-500' : 'bg-gray-300'
                              }`}
                            />
                            {v.is_online ? 'Online' : 'Offline'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-700">
                          {v.invoices_created}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={updatingUserId === v.id}
                            onClick={() => togglePlanTier(v)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                              v.plan_tier === 'pro'
                                ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {v.plan_tier.toUpperCase()} (Toggle)
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={updatingUserId === v.id || v.id === user?.id}
                            onClick={() => toggleRole(v)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                              v.role === 'admin'
                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {v.role}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Billing & Subscriptions */}
          {activeTab === 'billing' && (
            <AdminBillingTab
              adminId={user?.id}
              appSettings={appSettings}
              payments={subPayments}
              onReload={loadAdminData}
              onRefreshSettings={refreshSettings}
            />
          )}

          {/* TAB 4: Notifications Composer & Templates */}
          {activeTab === 'notifications' && (
            <AdminNotificationsTab
              vendors={vendors}
              templates={templates}
              onReload={loadAdminData}
            />
          )}

          {/* TAB 4: Pinned Dashboard Notices */}
          {activeTab === 'notices' && (
            <AdminNoticesTab
              adminId={user?.id}
              notices={notices}
              onReload={loadAdminData}
            />
          )}

          {/* TAB 6: Support Inbox */}
          {activeTab === 'support' && (
            <AdminSupportTab
              adminId={user?.id}
              tickets={tickets}
              initialTicketId={ticketFromUrl}
              onReload={loadAdminData}
            />
          )}

          {/* TAB 6: System Audit Logs */}
          {activeTab === 'logs' && (
            <div className="rounded-2xl border border-gray-200 bg-white shadow-xs">
              <div className="border-b border-gray-200 p-4">
                <h2 className="text-base font-bold text-gray-900">
                  System Audit Logs (Latest 100)
                </h2>
              </div>
              {logs.length === 0 ? (
                <div className="p-8 text-center text-sm text-gray-500">
                  No audit events recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {logs.map((log) => (
                    <li
                      key={log.id}
                      className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <span className="inline-flex rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs font-semibold text-gray-800">
                          {log.action}
                        </span>
                        <span className="ml-2 text-xs text-gray-500">
                          {log.entity_type} {log.entity_id ? `• ${log.entity_id}` : ''}
                        </span>
                        {log.metadata && (
                          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-gray-50 px-2.5 py-1.5 font-mono text-[11px] text-gray-600">
                            {JSON.stringify(log.metadata)}
                          </pre>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-gray-400">
                        {formatDateTime(log.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB 4: Notification Webhooks Guide */}
          {activeTab === 'webhooks' && (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Mail className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-bold text-gray-900">
                      Resend Email Alerts
                    </h2>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    Webhook Config
                  </span>
                </div>
                <p className="mt-3 text-sm text-gray-600">
                  Trigger automated transactional emails via Supabase Database Webhooks + Edge
                  Functions when:
                </p>
                <ul className="mt-3 space-y-2 text-xs text-gray-600">
                  <li className="rounded-lg bg-gray-50 p-2.5">
                    <span className="font-semibold text-gray-900">1. New Vendor Signup:</span>{' '}
                    Table <code className="font-mono">profiles</code> (INSERT) → Send welcome
                    onboarding email.
                  </li>
                  <li className="rounded-lg bg-gray-50 p-2.5">
                    <span className="font-semibold text-gray-900">2. Receipt Uploaded:</span>{' '}
                    Table <code className="font-mono">payment_proofs</code> (INSERT) → Notify
                    seller to review transfer proof.
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-bold text-gray-900">
                      Twilio / WhatsApp API
                    </h2>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    Webhook Config
                  </span>
                </div>
                <p className="mt-3 text-sm text-gray-600">
                  Send instant WhatsApp notifications when buyers upload receipts or vendors
                  confirm payment:
                </p>
                <ul className="mt-3 space-y-2 text-xs text-gray-600">
                  <li className="rounded-lg bg-gray-50 p-2.5">
                    <span className="font-semibold text-gray-900">1. Receipt Alert to Seller:</span>{' '}
                    Table <code className="font-mono">payment_proofs</code> (INSERT) → Ping
                    vendor&apos;s <code className="font-mono">whatsapp_number</code>.
                  </li>
                  <li className="rounded-lg bg-gray-50 p-2.5">
                    <span className="font-semibold text-gray-900">2. Payment Confirmed:</span>{' '}
                    Table <code className="font-mono">invoices</code> (UPDATE where{' '}
                    <code className="font-mono">status = &apos;paid&apos;</code>) → Send receipt
                    confirmation to buyer.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
