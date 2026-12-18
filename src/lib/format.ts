const nairaFormatter = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatNaira(amount: number | null | undefined): string {
  const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0
  return `₦${nairaFormatter.format(safeAmount)}`
}

export function getInitials(name: string | null | undefined, fallback = 'VN'): string {
  if (!name || !name.trim()) return fallback
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

const SHORT_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateShortCode(length = 7): string {
  const array = new Uint32Array(length)
  crypto.getRandomValues(array)
  let code = ''
  for (let i = 0; i < length; i++) {
    code += SHORT_CODE_CHARS[array[i] % SHORT_CODE_CHARS.length]
  }
  return code
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

export function normalizeWhatsAppNumber(phone: string | null | undefined): string {
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`
  }
  return digits
}

export function computeExpiryIso(hours: string): string | null {
  if (hours === 'none') return null
  const ms = Number(hours) * 60 * 60 * 1000
  return new Date(Date.now() + ms).toISOString()
}

export function buildCheckoutUrl(shortCode: string): string {
  const origin = window.location.origin.replace(/\/+$/, '')
  return `${origin}/i/${shortCode.trim()}`
}

export function sanitizePostgrestSearch(raw: string): string {
  // Strip PostgREST filter syntax characters (commas, parens, quotes, backslashes, wildcards)
  return raw.replace(/[(),.'"\\*%]/g, ' ').replace(/\s+/g, ' ').trim()
}
