import { useState, type FormEvent } from 'react'
import { Bell, CheckCircle2, Mail, RotateCcw, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { extractFunctionErrorMessage } from '../../lib/billing'
import type { NotificationTemplate, Profile } from '../../types/database'

type TargetMode = 'single' | 'all' | 'free' | 'pro' | 'unonboarded'

interface AdminNotificationsTabProps {
  vendors: Profile[]
  templates: NotificationTemplate[]
  onReload: () => Promise<void>
}

export function AdminNotificationsTab({
  vendors,
  templates,
  onReload,
}: AdminNotificationsTabProps) {
  // Send Notification Composer state
  const [targetMode, setTargetMode] = useState<TargetMode>('all')
  const [vendorSearch, setVendorSearch] = useState('')
  const [targetUserId, setTargetUserId] = useState<string>('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [actionUrl, setActionUrl] = useState('')
  const [sending, setSending] = useState(false)
  const [sendFeedback, setSendFeedback] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  // Template editing state
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [tplTitle, setTplTitle] = useState('')
  const [tplBody, setTplBody] = useState('')
  const [tplEnabled, setTplEnabled] = useState(true)
  const [savingTpl, setSavingTpl] = useState(false)

  // Test Admin Email Alert state
  const [testingEmail, setTestingEmail] = useState(false)
  const [emailTestMsg, setEmailTestMsg] = useState<string | null>(null)
  const [emailTestErr, setEmailTestErr] = useState<string | null>(null)

  const handleSendTestEmail = async () => {
    setEmailTestMsg(null)
    setEmailTestErr(null)
    setTestingEmail(true)
    try {
      const { data, error } = await supabase.functions.invoke(
        'send-admin-alert-email',
        {
          body: {
            event_key: 'admin_test_alert',
            title: 'Test Admin Audit Alert',
            body: 'This is a test audit alert from the Venda Admin Portal.',
            category: 'system',
            severity: 'info',
            action_url: '/admin?tab=notifications',
          },
        }
      )

      if (error) {
        const msg = await extractFunctionErrorMessage(
          error,
          'Unable to send test admin email.'
        )
        setEmailTestErr(msg)
        return
      }

      const payload = data as { skipped?: boolean; reason?: string; sent?: boolean } | null
      if (payload?.skipped) {
        setEmailTestErr(payload.reason || 'Email alert secrets are not configured yet.')
      } else {
        setEmailTestMsg('Test admin alert email sent successfully.')
      }
    } catch (err) {
      setEmailTestErr(
        err instanceof Error ? err.message : 'Unable to send test admin email.'
      )
    } finally {
      setTestingEmail(false)
    }
  }

  const matchingVendors = vendors.filter((v) => {
    const q = vendorSearch.trim().toLowerCase()
    if (!q) return true
    return (
      v.email.toLowerCase().includes(q) ||
      (v.business_name ?? '').toLowerCase().includes(q)
    )
  })

  const handleSend = async (e: FormEvent) => {
    e.preventDefault()
    setSendFeedback(null)
    setSendError(null)

    if (targetMode === 'single' && !targetUserId) {
      setSendError('Please select a vendor for Single Vendor mode.')
      return
    }

    setSending(true)
    try {
      const { data, error } = await supabase.rpc('admin_send_notification', {
        p_target_mode: targetMode,
        p_target_user_id: targetMode === 'single' ? targetUserId : null,
        p_title: title.trim(),
        p_body: body.trim(),
        p_action_url: actionUrl.trim() || null,
      })

      if (error) {
        throw new Error(error.message)
      }

      setSendFeedback(`Notification delivered to ${data ?? 0} recipient(s).`)
      setTitle('')
      setBody('')
      setActionUrl('')
      await onReload()
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : 'Failed to send notification.'
      )
    } finally {
      setSending(false)
    }
  }

  const startEditTemplate = (tpl: NotificationTemplate) => {
    setEditingKey(tpl.event_key)
    setTplTitle(tpl.title_template)
    setTplBody(tpl.body_template)
    setTplEnabled(tpl.is_enabled)
  }

  const handleSaveTemplate = async (eventKey: string) => {
    setSavingTpl(true)
    try {
      const { error } = await supabase.rpc('admin_save_notification_template', {
        p_event_key: eventKey,
        p_title_template: tplTitle,
        p_body_template: tplBody,
        p_is_enabled: tplEnabled,
      })
      if (!error) {
        setEditingKey(null)
        await onReload()
      }
    } finally {
      setSavingTpl(false)
    }
  }

  const handleResetTemplate = async (eventKey: string) => {
    setSavingTpl(true)
    try {
      const { error } = await supabase.rpc('admin_reset_notification_template', {
        p_event_key: eventKey,
      })
      if (!error) {
        setEditingKey(null)
        await onReload()
      }
    } finally {
      setSavingTpl(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Send Notification Composer */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSend}
          className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs lg:col-span-7"
        >
          <div className="mb-4 flex items-center gap-2">
            <Bell className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-gray-900">
              Send Notification
            </h2>
          </div>

          {sendFeedback && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {sendFeedback}
            </div>
          )}

          {sendError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {sendError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="notif-target-mode"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Target Audience
              </label>
              <select
                id="notif-target-mode"
                value={targetMode}
                onChange={(e) => setTargetMode(e.target.value as TargetMode)}
                className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              >
                <option value="all">All Vendors</option>
                <option value="single">Single Vendor</option>
                <option value="free">Free Vendors</option>
                <option value="pro">Pro Vendors</option>
                <option value="unonboarded">Un-onboarded Users</option>
              </select>
            </div>

            {targetMode === 'single' && (
              <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <input
                  type="text"
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  placeholder="Filter vendor by name or email..."
                  aria-label="Filter target vendor"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-indigo-600 focus:outline-none"
                />
                <select
                  aria-label="Select vendor"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="">-- Choose a vendor --</option>
                  {matchingVendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.business_name ? `${v.business_name} (${v.email})` : v.email}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="notif-title"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Title *
              </label>
              <input
                id="notif-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. New Feature Available"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="notif-body"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Message *
              </label>
              <textarea
                id="notif-body"
                rows={3}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a clear message for the vendor..."
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="notif-action-url"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Action URL (Optional)
              </label>
              <input
                id="notif-action-url"
                type="text"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="e.g. /dashboard or /settings"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Sending...' : 'Send Notification'}
            </button>
          </div>
        </form>

        {/* Live Card Preview */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Live Unread Preview
            </h3>
            <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
              <div className="flex items-start gap-2.5 border-l-4 border-indigo-600 bg-indigo-50/90 px-4 py-3.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-gray-900">
                    {title.trim() || 'Notification Title'}
                  </p>
                  <p className="mt-1 text-xs font-medium text-gray-700">
                    {body.trim() || 'Your notification message preview will appear here.'}
                  </p>
                  {actionUrl.trim() && (
                    <p className="mt-1.5 text-[11px] font-semibold text-indigo-700">
                      Action: {actionUrl.trim()}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-gray-900">
                Admin Email Audit Alerts
              </h3>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Verify that Resend (`RESEND_API_KEY` + `ADMIN_ALERT_EMAIL`) is configured
              for critical billing and security alerts.
            </p>

            {emailTestMsg && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                {emailTestMsg}
              </div>
            )}
            {emailTestErr && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {emailTestErr}
              </div>
            )}

            <button
              type="button"
              disabled={testingEmail}
              onClick={() => void handleSendTestEmail()}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60"
            >
              <Mail className="h-3.5 w-3.5" />
              {testingEmail ? 'Sending Test...' : 'Send Test Admin Email'}
            </button>
          </div>
        </div>
      </div>

      {/* Notification Templates Manager */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-xs">
        <div className="border-b border-gray-200 p-4 sm:p-5">
          <h2 className="text-base font-bold text-gray-900">
            Notification Templates ({templates.length})
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Customize automated notification copy. Available tokens vary by event:
            {' {{customer_name}}, {{short_code}}, {{total_amount}}, {{revision}}, {{ticket_subject}}'}.
          </p>
        </div>

        <div className="divide-y divide-gray-100">
          {templates.map((tpl) => {
            const isEditing = editingKey === tpl.event_key
            return (
              <div key={tpl.event_key} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-indigo-700">
                      {tpl.event_key}
                    </span>
                    <span className="ml-2 text-sm font-semibold text-gray-900">
                      {tpl.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        tpl.is_enabled
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {tpl.is_enabled ? 'Enabled' : 'Disabled'}
                    </span>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditTemplate(tpl)}
                        className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                      <input
                        type="checkbox"
                        checked={tplEnabled}
                        onChange={(e) => setTplEnabled(e.target.checked)}
                        className="rounded border-gray-300 text-indigo-600"
                      />
                      Enabled
                    </label>
                    <input
                      type="text"
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                      aria-label={`Title template for ${tpl.event_key}`}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900"
                    />
                    <textarea
                      rows={2}
                      value={tplBody}
                      onChange={(e) => setTplBody(e.target.value)}
                      aria-label={`Body template for ${tpl.event_key}`}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingTpl}
                        onClick={() => void handleSaveTemplate(tpl.event_key)}
                        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Save Template
                      </button>
                      <button
                        type="button"
                        disabled={savingTpl}
                        onClick={() => void handleResetTemplate(tpl.event_key)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset to Default
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingKey(null)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-gray-600">
                    <p className="font-semibold text-gray-800">{tpl.title_template}</p>
                    <p className="mt-0.5">{tpl.body_template}</p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
