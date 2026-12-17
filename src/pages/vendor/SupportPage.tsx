import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LifeBuoy, MessageSquare, Plus, Send } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { formatDateTime } from '../../lib/format'
import type {
  SupportTicket,
  TicketCategory,
  TicketMessage,
  TicketStatus,
} from '../../types/database'

const CATEGORY_OPTIONS: Array<{ value: TicketCategory; label: string }> = [
  { value: 'general', label: 'General Question' },
  { value: 'invoice', label: 'Invoice / Link Issue' },
  { value: 'payment_dispute', label: 'Payment Dispute' },
  { value: 'billing', label: 'Plan & Billing' },
  { value: 'account', label: 'Account & Bank Setup' },
  { value: 'bug', label: 'Report a Bug' },
]

const STATUS_BADGE: Record<TicketStatus, string> = {
  open: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-gray-100 text-gray-600 border-gray-200',
}

let ticketChannelSeq = 0

export function SupportPage() {
  const { user, profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [loading, setLoading] = useState(true)

  // New ticket form
  const [showNewForm, setShowNewForm] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<TicketCategory>('general')
  const [invoiceCode, setInvoiceCode] = useState('')
  const [initialMessage, setInitialMessage] = useState('')
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Thread reply
  const [replyBody, setReplyBody] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  const userId = user?.id

  const fetchTickets = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (!error && data) {
      setTickets(data as SupportTicket[])
    }
    setLoading(false)
  }, [userId])

  const fetchMessages = useCallback(async (ticketId: string) => {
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
    const run = async () => {
      await fetchTickets()
    }
    void run()
  }, [fetchTickets])

  const ticketParam = searchParams.get('ticket')
  useEffect(() => {
    if (!ticketParam || tickets.length === 0) return
    const exists = tickets.find((t) => t.id === ticketParam)
    if (!exists) return
    const timer = window.setTimeout(() => {
      setSelectedTicketId(exists.id)
      setSearchParams({}, { replace: true })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [ticketParam, tickets, setSearchParams])

  useEffect(() => {
    if (!selectedTicketId) return
    let cancelled = false

    const run = async () => {
      await fetchMessages(selectedTicketId)
    }
    void run()

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      const instanceId = `${++ticketChannelSeq}-${crypto.randomUUID()}`
      channel = supabase
        .channel(`vendor-ticket-${selectedTicketId}-${instanceId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'ticket_messages',
            filter: `ticket_id=eq.${selectedTicketId}`,
          },
          (payload) => {
            if (cancelled) return
            const msg = payload.new as TicketMessage
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev
              return [...prev, msg]
            })
          }
        )
        .subscribe()
    } catch (err) {
      console.warn('SupportPage Realtime subscription error:', err)
    }

    return () => {
      cancelled = true
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [selectedTicketId, fetchMessages])

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault()
    if (!userId || !user?.email) return
    setFormError(null)

    if (!subject.trim() || !initialMessage.trim()) {
      setFormError('Please enter a subject and message.')
      return
    }

    setCreating(true)
    try {
      const { data: ticket, error: ticketErr } = await supabase
        .from('support_tickets')
        .insert({
          user_id: userId,
          email: profile?.email || user.email,
          subject: subject.trim(),
          category,
          invoice_short_code: invoiceCode.trim() || null,
        })
        .select('*')
        .single()

      if (ticketErr || !ticket) {
        throw new Error(ticketErr?.message || 'Failed to create ticket.')
      }

      const createdTicket = ticket as SupportTicket

      const { error: msgErr } = await supabase.from('ticket_messages').insert({
        ticket_id: createdTicket.id,
        sender_id: userId,
        sender_role: 'vendor',
        body: initialMessage.trim(),
      })

      if (msgErr) {
        throw new Error(msgErr.message)
      }

      setSubject('')
      setCategory('general')
      setInvoiceCode('')
      setInitialMessage('')
      setShowNewForm(false)
      await fetchTickets()
      setSelectedTicketId(createdTicket.id)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit ticket.')
    } finally {
      setCreating(false)
    }
  }

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault()
    if (!userId || !selectedTicketId || !replyBody.trim()) return

    setSendingReply(true)
    try {
      const { data, error } = await supabase
        .from('ticket_messages')
        .insert({
          ticket_id: selectedTicketId,
          sender_id: userId,
          sender_role: 'vendor',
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
      }
    } finally {
      setSendingReply(false)
    }
  }

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) ?? null

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900">
            <LifeBuoy className="h-6 w-6 text-indigo-600" />
            Help &amp; Support
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Contact Venda Support for order disputes, account help, or billing questions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Support Ticket
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreateTicket}
          className="mt-6 rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <h2 className="text-base font-bold text-gray-900">Submit a Support Request</h2>
          {formError && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="ticket-subject" className="mb-1 block text-xs font-semibold text-gray-700">
                Subject *
              </label>
              <input
                id="ticket-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ticket-category" className="mb-1 block text-xs font-semibold text-gray-700">
                Category
              </label>
              <select
                id="ticket-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ticket-invoice" className="mb-1 block text-xs font-semibold text-gray-700">
                Invoice Short Code (Optional)
              </label>
              <input
                id="ticket-invoice"
                type="text"
                value={invoiceCode}
                onChange={(e) => setInvoiceCode(e.target.value.toUpperCase())}
                placeholder="e.g. K8X92AB"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 font-mono text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ticket-message" className="mb-1 block text-xs font-semibold text-gray-700">
                Message *
              </label>
              <textarea
                id="ticket-message"
                rows={3}
                required
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Tickets List + Thread */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-gray-200 bg-white shadow-xs">
            <div className="border-b border-gray-100 px-4 py-3">
              <h2 className="text-sm font-bold text-gray-900">Your Tickets</h2>
            </div>

            {loading ? (
              <div className="p-6 text-center text-xs text-gray-500">
                Loading tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-500">
                You have not submitted any support tickets yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTicketId(t.id)}
                    className={`w-full px-4 py-3.5 text-left transition hover:bg-gray-50 ${
                      selectedTicketId === t.id ? 'bg-indigo-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-gray-900">
                        {t.subject}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          STATUS_BADGE[t.status]
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {t.category.replace('_', ' ')}
                      {t.invoice_short_code ? ` - #${t.invoice_short_code}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="flex min-h-[360px] flex-col rounded-2xl border border-gray-200 bg-white shadow-xs">
            {activeTicket ? (
              <>
                <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">
                      {activeTicket.subject}
                    </h2>
                    <p className="text-xs text-gray-500">
                      Opened {formatDateTime(activeTicket.created_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                      STATUS_BADGE[activeTicket.status]
                    }`}
                  >
                    {activeTicket.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {messages.map((msg) => {
                    const isVendor = msg.sender_role === 'vendor'
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                          isVendor
                            ? 'ml-auto bg-indigo-600 text-white'
                            : 'mr-auto border border-gray-200 bg-gray-50 text-gray-900'
                        }`}
                      >
                        <p className="text-[11px] font-semibold opacity-80">
                          {isVendor ? 'You' : 'Venda Support'}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">{msg.body}</p>
                        <p className="mt-1 text-[10px] opacity-70">
                          {formatDateTime(msg.created_at)}
                        </p>
                      </div>
                    )
                  })}
                </div>

                {activeTicket.status !== 'closed' && (
                  <form
                    onSubmit={handleSendReply}
                    className="flex items-center gap-2 border-t border-gray-100 p-3.5"
                  >
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply..."
                      aria-label="Ticket reply message"
                      className="flex-1 rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyBody.trim()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-sm text-gray-500">
                <MessageSquare className="mb-2 h-8 w-8 text-gray-300" />
                Select a ticket on the left or create a new support request.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
