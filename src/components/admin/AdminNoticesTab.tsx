import { useState, type FormEvent } from 'react'
import { Megaphone, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/format'
import type { Notice, NoticeSeverity } from '../../types/database'

interface AdminNoticesTabProps {
  adminId: string | undefined
  notices: Notice[]
  onReload: () => Promise<void>
}

export function AdminNoticesTab({
  adminId,
  notices,
  onReload,
}: AdminNoticesTabProps) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [severity, setSeverity] = useState<NoticeSeverity>('info')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    setError(null)
    setSaving(true)

    try {
      const { data, error: insertErr } = await supabase
        .from('notices')
        .insert({
          title: title.trim(),
          body: body.trim(),
          severity,
          is_active: true,
          created_by: adminId ?? null,
        })
        .select('*')
        .single()

      if (insertErr) throw new Error(insertErr.message)

      if (adminId && data) {
        await supabase.from('system_logs').insert({
          actor_id: adminId,
          action: 'notice_created',
          entity_type: 'notices',
          entity_id: (data as Notice).id,
          metadata: { title: title.trim(), severity },
        })
      }

      setTitle('')
      setBody('')
      setSeverity('info')
      await onReload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create notice.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (notice: Notice) => {
    const nextActive = !notice.is_active
    const { error: updateErr } = await supabase
      .from('notices')
      .update({ is_active: nextActive, updated_at: new Date().toISOString() })
      .eq('id', notice.id)

    if (!updateErr) {
      if (adminId) {
        await supabase.from('system_logs').insert({
          actor_id: adminId,
          action: 'notice_toggled',
          entity_type: 'notices',
          entity_id: notice.id,
          metadata: { is_active: nextActive },
        })
      }
      await onReload()
    }
  }

  const handleDelete = async (notice: Notice) => {
    const { error: delErr } = await supabase
      .from('notices')
      .delete()
      .eq('id', notice.id)

    if (!delErr) {
      if (adminId) {
        await supabase.from('system_logs').insert({
          actor_id: adminId,
          action: 'notice_deleted',
          entity_type: 'notices',
          entity_id: notice.id,
          metadata: { title: notice.title },
        })
      }
      await onReload()
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs lg:col-span-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-gray-900">
            Publish Dashboard Notice
          </h2>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="notice-title"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Banner Title *
            </label>
            <input
              id="notice-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Scheduled Maintenance Tonight"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="notice-severity"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Severity
            </label>
            <select
              id="notice-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as NoticeSeverity)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            >
              <option value="info">Info (Indigo, dismissible)</option>
              <option value="warning">Warning (Amber, dismissible)</option>
              <option value="critical">Critical (Rose, pinned)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="notice-body"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Message *
            </label>
            <textarea
              id="notice-body"
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Details shown on vendor Dashboard and Settings..."
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? 'Publishing...' : 'Publish Notice'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-gray-200 bg-white shadow-xs lg:col-span-7">
        <div className="border-b border-gray-200 p-4 sm:p-5">
          <h2 className="text-base font-bold text-gray-900">
            All Notices ({notices.length})
          </h2>
        </div>

        {notices.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No notices created yet.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {notices.map((n) => (
              <div
                key={n.id}
                className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-gray-900">{n.title}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-700">
                      {n.severity}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        n.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {n.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">{n.body}</p>
                  <p className="mt-1 text-[10px] text-gray-400">
                    {formatDateTime(n.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(n)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    {n.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(n)}
                    aria-label={`Delete notice ${n.title}`}
                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
