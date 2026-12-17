import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, CheckCheck, ExternalLink, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/format'
import type { UserNotification } from '../../types/database'

interface NotificationBellProps {
  userId: string
}

let notificationChannelSeq = 0

export function NotificationBell({ userId }: NotificationBellProps) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<UserNotification[]>([])
  const [selected, setSelected] = useState<UserNotification | null>(null)
  const [markingAll, setMarkingAll] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadInitial = async () => {
      const { data, error } = await supabase
        .from('user_notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(30)

      if (!cancelled && !error && data) {
        setNotifications(data as UserNotification[])
      }
    }
    void loadInitial()

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      const instanceId = `${++notificationChannelSeq}-${crypto.randomUUID()}`
      channel = supabase
        .channel(`user-notifications-${userId}-${instanceId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'user_notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (cancelled) return
            if (payload.eventType === 'INSERT') {
              const next = payload.new as UserNotification
              setNotifications((prev) => {
                if (prev.some((n) => n.id === next.id)) return prev
                return [next, ...prev].slice(0, 30)
              })
            } else if (payload.eventType === 'UPDATE') {
              const updated = payload.new as UserNotification
              setNotifications((prev) =>
                prev.map((n) => (n.id === updated.id ? updated : n))
              )
              setSelected((prev) => (prev?.id === updated.id ? updated : prev))
            }
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('NotificationBell Realtime subscription error:', err)
    }

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [userId])

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const unreadCount = notifications.filter((n) => !n.is_read).length

  const handleOpenNotification = async (item: UserNotification) => {
    const nowIso = new Date().toISOString()
    const readItem: UserNotification = {
      ...item,
      is_read: true,
      read_at: item.read_at ?? nowIso,
    }
    setSelected(readItem)

    if (!item.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? readItem : n))
      )
      await supabase.rpc('mark_user_notification_read', {
        p_notification_id: item.id,
      })
    }
  }

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return
    setMarkingAll(true)
    try {
      const nowIso = new Date().toISOString()
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at ?? nowIso }))
      )
      await supabase.rpc('mark_all_user_notifications_read')
    } finally {
      setMarkingAll(false)
    }
  }

  const handleAction = (url: string) => {
    setOpen(false)
    setSelected(null)
    if (url.startsWith('http://') || url.startsWith('https://')) {
      window.open(url, '_blank', 'noopener,noreferrer')
    } else {
      navigate(url)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        data-testid="notification-bell-btn"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-panel"
          className="fixed inset-x-3 top-16 z-50 flex max-h-[80dvh] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-gray-900">Notifications</h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!selected && unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all as read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body: either In-Panel Reader Overlay or List */}
          {selected ? (
            <div className="flex flex-1 flex-col overflow-y-auto p-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Notifications
              </button>

              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                <p className="text-sm font-bold text-gray-900">{selected.title}</p>
                <p className="mt-1 text-[11px] text-gray-400">
                  {formatDateTime(selected.created_at)}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">
                  {selected.body}
                </p>

                {selected.action_url && (
                  <button
                    type="button"
                    onClick={() => handleAction(selected.action_url!)}
                    className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Open
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleOpenNotification(item)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-gray-50 ${
                      !item.is_read
                        ? 'border-l-4 border-indigo-600 bg-indigo-50/90'
                        : 'bg-white'
                    }`}
                  >
                    {!item.is_read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-xs ${
                          !item.is_read
                            ? 'font-bold text-gray-900'
                            : 'font-medium text-gray-800'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p
                        className={`mt-0.5 line-clamp-2 text-xs ${
                          !item.is_read
                            ? 'font-medium text-gray-700'
                            : 'text-gray-500'
                        }`}
                      >
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] text-gray-400">
                        {formatDateTime(item.created_at)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
