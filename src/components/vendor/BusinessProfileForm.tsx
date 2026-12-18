import { useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ImagePlus,
  Landmark,
  Phone,
  Upload,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getInitials } from '../../lib/format'
import type { Profile } from '../../types/database'
import { LoadingOverlay } from '../ui/FullScreenLoader'

const MAX_LOGO_BYTES = 500 * 1024 // 500KB

const NIGERIAN_BANKS = [
  'Access Bank',
  'First Bank of Nigeria',
  'Guaranty Trust Bank (GTBank)',
  'Kuda Microfinance Bank',
  'Moniepoint MFB',
  'OPay Digital Services',
  'PalmPay',
  'Sterling Bank',
  'UBA (United Bank for Africa)',
  'Wema Bank',
  'Zenith Bank',
]

interface BusinessProfileFormProps {
  userId: string
  profile: Profile | null
  submitLabel: string
  loadingMessage?: string
  onSuccess: () => Promise<void> | void
}

export function BusinessProfileForm({
  userId,
  profile,
  submitLabel,
  loadingMessage = 'Saving your store...',
  onSuccess,
}: BusinessProfileFormProps) {
  const [businessName, setBusinessName] = useState(profile?.business_name ?? '')
  const [whatsappNumber, setWhatsappNumber] = useState(profile?.whatsapp_number ?? '')
  const [bankName, setBankName] = useState(profile?.bank_name ?? '')
  const [accountNumber, setAccountNumber] = useState(profile?.account_number ?? '')
  const [accountName, setAccountName] = useState(profile?.account_name ?? '')
  const [logoUrl, setLogoUrl] = useState(profile?.logo_url ?? '')

  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(profile?.logo_url ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const handleLogoSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null)
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).')
      return
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('Logo must be 500KB or smaller. Please compress or choose a smaller image.')
      return
    }

    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSavedMessage(null)

    const cleanAccountNo = accountNumber.replace(/\D/g, '')
    if (cleanAccountNo.length !== 10) {
      setError('Please enter a valid 10-digit NUBAN bank account number.')
      return
    }

    setSubmitting(true)
    try {
      let finalLogoUrl = logoUrl || null

      if (logoFile) {
        const ext = logoFile.name.split('.').pop()?.toLowerCase() || 'png'
        const filePath = `${userId}/logo-${Date.now()}.${ext}`
        const { error: uploadError } = await supabase.storage
          .from('logos')
          .upload(filePath, logoFile, { upsert: true })

        if (uploadError) {
          throw new Error(`Logo upload failed: ${uploadError.message}`)
        }

        const { data: urlData } = supabase.storage.from('logos').getPublicUrl(filePath)
        finalLogoUrl = urlData.publicUrl
        setLogoUrl(finalLogoUrl)
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          business_name: businessName.trim(),
          whatsapp_number: whatsappNumber.trim(),
          bank_name: bankName.trim(),
          account_number: cleanAccountNo,
          account_name: accountName.trim(),
          logo_url: finalLogoUrl,
          is_onboarded: true,
        })
        .eq('id', userId)

      if (updateError) {
        throw new Error(updateError.message)
      }

      setLogoFile(null)
      setSavedMessage('Business profile saved successfully.')
      await onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save business profile.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <LoadingOverlay open={submitting} message={loadingMessage} />
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {savedMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {savedMessage}
        </div>
      )}

      {/* Brand Logo Upload */}
      <div className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 sm:flex-row sm:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-indigo-600 text-lg font-bold text-white shadow-sm">
          {logoPreview ? (
            <img src={logoPreview} alt="Store logo" className="h-full w-full object-cover" />
          ) : (
            getInitials(businessName)
          )}
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-gray-900">Store Logo (Optional)</p>
          <p className="mt-0.5 text-xs text-gray-500">
            Shown on your checkout links and navbar. PNG, JPG or WebP, max 500KB.
          </p>
          <label className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-xs transition hover:bg-gray-50">
            {logoPreview ? <Upload className="h-3.5 w-3.5" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {logoPreview ? 'Change logo' : 'Upload logo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoSelect}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Business Identity */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="biz-name" className="mb-1.5 block text-sm font-medium text-gray-700">
            Business / Store Name *
          </label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              id="biz-name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Lagos Luxe Thrift"
              className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pr-4 pl-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="wa-number" className="mb-1.5 block text-sm font-medium text-gray-700">
            WhatsApp Number *
          </label>
          <div className="relative">
            <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              id="wa-number"
              type="tel"
              required
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g. 08031234567 or +234803..."
              className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pr-4 pl-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Payout Bank Details */}
      <div className="rounded-2xl border border-gray-200 p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Landmark className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-gray-900">
            Bank Transfer Payout Details
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="bank-name" className="mb-1.5 block text-sm font-medium text-gray-700">
              Bank Name *
            </label>
            <input
              id="bank-name"
              type="text"
              list="nigerian-banks"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Select or type bank name (e.g. GTBank, OPay, Moniepoint)"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
            <datalist id="nigerian-banks">
              {NIGERIAN_BANKS.map((bank) => (
                <option key={bank} value={bank} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="acct-number" className="mb-1.5 block text-sm font-medium text-gray-700">
              Account Number (10 digits) *
            </label>
            <input
              id="acct-number"
              type="text"
              inputMode="numeric"
              maxLength={10}
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="0123456789"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 font-mono text-sm tracking-wider text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="acct-name" className="mb-1.5 block text-sm font-medium text-gray-700">
              Account Name *
            </label>
            <input
              id="acct-name"
              type="text"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g. Lagos Luxe Enterprises"
              className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
            />
          </div>
        </div>

        {profile?.is_onboarded &&
          (bankName.trim() !== (profile.bank_name ?? '').trim() ||
            accountNumber.trim() !== (profile.account_number ?? '').trim() ||
            accountName.trim() !== (profile.account_name ?? '').trim()) && (
            <div
              data-testid="bank-change-warning"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-relaxed">
                You are changing your payout bank details. Buyers on future and unpaid
                invoices will see the updated account, and a security alert will be logged.
              </p>
            </div>
          )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Saving...' : submitLabel}
      </button>
    </form>
  )
}
