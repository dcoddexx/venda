import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LifeBuoy, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/format'
import type { SupportTicket, TicketMessage, TicketStatus } from '../../types/database'

interface AdminSupportTabProps {
  adminId: string | undefined
  tickets: SupportTicket[]
  initialTicketId?: string | null
  onReload: () => Promise<void>
}

const STATUS_OPTIONS: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed']
let adminTicketChannelSeq = 0

export function AdminSupportTab({
  adminId,
  tickets,
  initialTicketId = null,
  onReload,
}: AdminSupportTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all')
  const [manualSelectedId, setManualSelectedId] = useState<string | null>(null)
  const selectedId = manualSelectedId ?? initialTicketId
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [replyBody, setReplyBody] = useState('')
  const [sending, setSending] = useState(false)

  const fetchThread = useCallback(async (ticketId: string) => {
    const { data, error } = await supabase
      .from('ticket_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true })

    if (!error && data) {
      setMessages(data as TicketMessage[])
    }
  }, [])

  useEffect(() => {
    if (!selectedId) return
    let cancelled = false

    const run = async () => {
      await fetchThread(selectedId)
    }
    void run()

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      const instanceId = `${++adminTicketChannelSeq}-${crypto.randomUUID()}`
      channel = supabase
        .channel(`admin-ticket-thread-${selectedId}-${instanceId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'ticket_messages',
            filter: `ticket_id=eq.${selectedId}`,
          },
          (payload) => {
            if (cancelled) return
            const next = payload.new as TicketMessage
            setMessages((prev) => {
              if (prev.some((m) => m.id === next.id)) return prev
              return [...prev, next]
            })
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('AdminSupportTab Realtime error:', err)
    }

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [selectedId, fetchThread])

  const filteredTickets =
    statusFilter === 'all'
      ? tickets
      : tickets.filter((t) => t.status === statusFilter)

  const activeTicket = tickets.find((t) => t.id === selectedId) ?? null

  const handleStatusChange = async (ticketId: string, nextStatus: TicketStatus) => {
    const { error } = await supabase
      .from('support_tickets')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', ticketId)

    if (!error) {
      await onReload()
    }
  }

  const handleReply = async (e: FormEvent) => {
    e.preventDefault()
    if (!adminId || !selectedId || !replyBody.trim()) return

    setSending(true)
    try {
      const { data, error } = await supabase
        .from('ticket_messages')
        .insert({
          ticket_id: selectedId,
          sender_id: adminId,
          sender_role: 'admin',
          body: replyBody.trim(),
        })
        .select('*')
        .single()

      if (!error && data) {
        setMessages((prev) => {
          const next = data as TicketMessage
          if (prev.some((m) => m.id === next.id)) return prev
          return [...prev, next]
        })
        setReplyBody('')
        await onReload()
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="rounded-2xl border border-gray-200 bg-white shadow-xs lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 p-4">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-gray-900">
              Support Inbox ({filteredTickets.length})
            </h2>
          </div>

          <select
            aria-label="Filter tickets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-700"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="p-8 text-center text-xs text-gray-500">
            No support tickets match this filter.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredTickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setManualSelectedId(t.id)}
                className={`w-full p-4 text-left transition hover:bg-gray-50 ${
                  selectedId === t.id ? 'bg-indigo-50/70' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {t.subject}
                  </p>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-700">
                    {t.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {t.email} - {t.category.replace('_', ' ')}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex min-h-[380px] flex-col rounded-2xl border border-gray-200 bg-white shadow-xs lg:col-span-7">
        {activeTicket ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  {activeTicket.subject}
                </h3>
                <p className="text-xs text-gray-500">
                  {activeTicket.email}
                  {activeTicket.invoice_short_code
                    ? ` - Invoice #${activeTicket.invoice_short_code}`
                    : ''}
                </p>
              </div>

              <select
                aria-label="Update ticket status"
                value={activeTicket.status}
                onChange={(e) =>
                  void handleStatusChange(
                    activeTicket.id,
                    e.target.value as TicketStatus
                  )
                }
                className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {messages.map((msg) => {
                const isAdmin = msg.sender_role === 'admin'
                return (
                  <div
                    key={msg.id}
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      isAdmin
                        ? 'ml-auto bg-indigo-600 text-white'
                        : 'mr-auto border border-gray-200 bg-gray-50 text-gray-900'
                    }`}
                  >
                    <p className="text-[11px] font-semibold opacity-80">
                      {isAdmin ? 'Admin Reply' : 'Vendor'}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{msg.body}</p>
                    <p className="mt-1 text-[10px] opacity-70">
                      {formatDateTime(msg.created_at)}
                    </p>
                  </div>
                )
              })}
            </div>

            <form
              onSubmit={handleReply}
              className="flex items-center gap-2 border-t border-gray-100 p-3.5"
            >
              <input
                type="text"
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Write an admin reply..."
                aria-label="Admin reply message"
                className="flex-1 rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !replyBody.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Reply
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-gray-500">
            Select a support ticket from the inbox to view and reply.
          </div>
        )}
      </div>
    </div>
  )
}
