import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { Notice, NoticeSeverity } from '../../types/database'

const SEVERITY_STYLES: Record<
  NoticeSeverity,
  { wrapper: string; icon: typeof Info; iconColor: string }
> = {
  info: {
    wrapper: 'border-indigo-200 bg-indigo-50 text-indigo-950',
    icon: Info,
    iconColor: 'text-indigo-600',
  },
  warning: {
    wrapper: 'border-amber-200 bg-amber-50 text-amber-950',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
  },
  critical: {
    wrapper: 'border-rose-200 bg-rose-50 text-rose-950',
    icon: AlertCircle,
    iconColor: 'text-rose-600',
  },
}

let noticeChannelSeq = 0

export function NoticeBanner() {
  const [notices, setNotices] = useState<Notice[]>([])
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('venda_dismissed_notices')
      return raw ? (JSON.parse(raw) as string[]) : []
    } catch {
      return []
    }
  })

  const fetchNotices = useCallback(async () => {
    const { data, error } = await supabase
      .from('notices')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    if (!error && data) {
      setNotices(data as Notice[])
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      const { data, error } = await supabase
        .from('notices')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })

      if (!cancelled && !error && data) {
        setNotices(data as Notice[])
      }
    }
    void run()

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      const instanceId = `${++noticeChannelSeq}-${crypto.randomUUID()}`
      channel = supabase
        .channel(`venda-notices-feed-${instanceId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notices' },
          () => {
            if (!cancelled) {
              void fetchNotices()
            }
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('NoticeBanner Realtime subscription error:', err)
    }

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [fetchNotices])

  const handleDismiss = (id: string) => {
    const next = [...dismissedIds, id]
    setDismissedIds(next)
    try {
      sessionStorage.setItem('venda_dismissed_notices', JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }

  const visibleNotices = notices.filter(
    (n) => n.severity === 'critical' || !dismissedIds.includes(n.id)
  )

  if (visibleNotices.length === 0) return null

  return (
    <div className="mb-5 space-y-2.5" data-testid="notice-banner-list">
      {visibleNotices.map((notice) => {
        const style = SEVERITY_STYLES[notice.severity] ?? SEVERITY_STYLES.info
        const Icon = style.icon

        return (
          <div
            key={notice.id}
            data-testid={`notice-banner-${notice.id}`}
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${style.wrapper}`}
          >
            <div className="flex items-start gap-2.5">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
              <div>
                <p className="font-bold">{notice.title}</p>
                <p className="mt-0.5 text-xs opacity-90">{notice.body}</p>
              </div>
            </div>

            {notice.severity !== 'critical' && (
              <button
                type="button"
                onClick={() => handleDismiss(notice.id)}
                aria-label={`Dismiss ${notice.title}`}
                className="rounded-lg p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
