export type UserRole = 'vendor' | 'admin'
export type PlanTier = 'free' | 'pro'
export type InvoiceStatus = 'unpaid' | 'receipt_uploaded' | 'paid' | 'cancelled'

export interface Profile {
  id: string
  email: string
  business_name: string | null
  whatsapp_number: string | null
  bank_name: string | null
  account_number: string | null
  account_name: string | null
  logo_url: string | null
  role: UserRole
  plan_tier: PlanTier
  invoices_created: number
  is_onboarded: boolean
  is_online: boolean
  last_seen_at: string | null
}

export interface AppSettings {
  id: number
  vat_rate: number
  free_invoice_limit: number
}

export interface InvoiceItem {
  id: string
  invoice_id: string
  description: string
  quantity: number
  unit_price: number
  line_total: number
}

export interface PaymentProof {
  id: string
  invoice_id: string
  sender_name: string
  receipt_url: string
  submitted_at: string
  verified_at: string | null
}

export interface Invoice {
  id: string
  short_code: string
  seller_id: string
  customer_name: string
  customer_phone: string | null
  subtotal: number
  delivery_fee: number
  discount_amount: number
  vat_applied: boolean
  vat_rate_snapshot: number
  vat_amount: number
  total_amount: number
  status: InvoiceStatus
  notes: string | null
  expires_at: string | null
  created_at: string
  revision?: number
  last_edited_at?: string | null
  updated_at?: string | null
  invoice_items?: InvoiceItem[]
  payment_proofs?: PaymentProof[]
}

export interface SystemLog {
  id: string
  actor_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

export interface PublicInvoicePayload {
  id: string
  short_code: string
  customer_name: string
  customer_phone: string | null
  subtotal: number
  delivery_fee: number
  discount_amount: number
  vat_applied: boolean
  vat_rate_snapshot: number
  vat_amount: number
  total_amount: number
  status: InvoiceStatus
  notes: string | null
  expires_at: string | null
  created_at: string
  revision?: number
  last_edited_at?: string | null
  is_expired: boolean
  seller: {
    business_name: string | null
    whatsapp_number: string | null
    bank_name: string | null
    account_number: string | null
    account_name: string | null
    logo_url: string | null
    is_online?: boolean
  }
  items: Array<{
    id: string
    description: string
    quantity: number
    unit_price: number
    line_total: number
  }>
  payment_proofs?: Array<{
    id: string
    sender_name: string
    receipt_url: string
    submitted_at: string
    verified_at: string | null
  }>
}

export interface UserNotification {
  id: string
  user_id: string
  event_key: string
  title: string
  body: string
  action_url: string | null
  metadata: Record<string, unknown>
  is_read: boolean
  read_at: string | null
  created_at: string
}

export interface NotificationTemplate {
  event_key: string
  label: string
  title_template: string
  body_template: string
  default_title_template: string
  default_body_template: string
  is_enabled: boolean
  updated_at: string
}

export type NoticeSeverity = 'info' | 'warning' | 'critical'

export interface Notice {
  id: string
  title: string
  body: string
  severity: NoticeSeverity
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type TicketCategory =
  | 'general'
  | 'billing'
  | 'invoice'
  | 'payment_dispute'
  | 'bug'
  | 'account'

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export interface SupportTicket {
  id: string
  user_id: string
  email: string
  subject: string
  category: TicketCategory
  status: TicketStatus
  invoice_short_code: string | null
  created_at: string
  updated_at: string
}

export interface TicketMessage {
  id: string
  ticket_id: string
  sender_id: string
  sender_role: 'vendor' | 'admin'
  body: string
  created_at: string
}
