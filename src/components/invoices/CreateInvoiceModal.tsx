import { useState, type FormEvent } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { computeExpiryIso, formatNaira, generateShortCode } from '../../lib/format'
import type { AppSettings, Invoice, InvoiceItem } from '../../types/database'
import { LoadingOverlay } from '../ui/FullScreenLoader'

interface DraftItem {
  key: string
  description: string
  quantity: number
  unit_price: string
}

interface CreateInvoiceModalProps {
  open: boolean
  sellerId: string
  appSettings: AppSettings
  editingInvoice?: Invoice | null
  onClose: () => void
  onCreated: (invoice: Invoice) => Promise<void> | void
}

const EXPIRY_OPTIONS = [
  { label: '24 Hours', value: '24' },
  { label: '48 Hours', value: '48' },
  { label: '7 Days', value: '168' },
  { label: 'No Expiry', value: 'none' },
]

export function CreateInvoiceModal({
  open,
  sellerId,
  appSettings,
  editingInvoice = null,
  onClose,
  onCreated,
}: CreateInvoiceModalProps) {
  const isEditing = Boolean(editingInvoice)

  const [customerName, setCustomerName] = useState(editingInvoice?.customer_name ?? '')
  const [customerPhone, setCustomerPhone] = useState(editingInvoice?.customer_phone ?? '')
  const [items, setItems] = useState<DraftItem[]>(() => {
    if (editingInvoice?.invoice_items && editingInvoice.invoice_items.length > 0) {
      return editingInvoice.invoice_items.map((item) => ({
        key: item.id || crypto.randomUUID(),
        description: item.description,
        quantity: item.quantity,
        unit_price: String(item.unit_price),
      }))
    }
    return [{ key: crypto.randomUUID(), description: '', quantity: 1, unit_price: '' }]
  })
  const [deliveryFee, setDeliveryFee] = useState(
    editingInvoice ? String(editingInvoice.delivery_fee ?? 0) : '0'
  )
  const [discountAmount, setDiscountAmount] = useState(
    editingInvoice ? String(editingInvoice.discount_amount ?? 0) : '0'
  )
  const [vatApplied, setVatApplied] = useState(editingInvoice?.vat_applied ?? false)
  const [expiryHours, setExpiryHours] = useState(editingInvoice ? 'keep' : '48')
  const [notes, setNotes] = useState(editingInvoice?.notes ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.quantity) || 0)
    const price = Math.max(0, Number(item.unit_price) || 0)
    return sum + qty * price
  }, 0)

  const parsedDelivery = Math.max(0, Number(deliveryFee) || 0)
  const parsedDiscount = Math.max(0, Number(discountAmount) || 0)
  const discountedSubtotal = Math.max(0, subtotal - parsedDiscount)
  const vatRate = Number(appSettings.vat_rate ?? 7.5)
  const vatAmount = vatApplied
    ? Math.round(((discountedSubtotal * vatRate) / 100) * 100) / 100
    : 0
  const totalAmount = Math.max(0, discountedSubtotal + parsedDelivery + vatAmount)

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      { key: crypto.randomUUID(), description: '', quantity: 1, unit_price: '' },
    ])
  }

  const removeItemRow = (key: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev))
  }

  const updateItem = (key: string, field: keyof DraftItem, value: string | number) => {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const validItems = items.filter(
      (item) => item.description.trim().length > 0 && Number(item.unit_price) > 0 && Number(item.quantity) > 0
    )

    if (validItems.length === 0) {
      setError('Please add at least one item with a description, quantity, and price.')
      return
    }

    setSubmitting(true)
    try {
      if (isEditing && editingInvoice) {
        if (
          editingInvoice.status !== 'unpaid' ||
          (editingInvoice.payment_proofs?.length ?? 0) > 0
        ) {
          throw new Error('Only unpaid invoices without uploaded receipts can be edited.')
        }

        const nextExpiresAt =
          expiryHours === 'keep'
            ? editingInvoice.expires_at
            : computeExpiryIso(expiryHours)

        const { data: updatedRow, error: updateError } = await supabase
          .from('invoices')
          .update({
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim() || null,
            subtotal,
            delivery_fee: parsedDelivery,
            discount_amount: parsedDiscount,
            vat_applied: vatApplied,
            vat_rate_snapshot: vatRate,
            vat_amount: vatAmount,
            total_amount: totalAmount,
            notes: notes.trim() || null,
            expires_at: nextExpiresAt,
          })
          .eq('id', editingInvoice.id)
          .eq('seller_id', sellerId)
          .eq('status', 'unpaid')
          .select('*')
          .single()

        if (updateError || !updatedRow) {
          throw new Error(updateError?.message || 'Failed to update invoice.')
        }

        const { error: deleteItemsErr } = await supabase
          .from('invoice_items')
          .delete()
          .eq('invoice_id', editingInvoice.id)

        if (deleteItemsErr) {
          throw new Error(deleteItemsErr.message)
        }

        const itemsPayload = validItems.map((item) => {
          const qty = Number(item.quantity)
          const price = Number(item.unit_price)
          return {
            invoice_id: editingInvoice.id,
            description: item.description.trim(),
            quantity: qty,
            unit_price: price,
            line_total: qty * price,
          }
        })

        const { data: insertedItems, error: itemsError } = await supabase
          .from('invoice_items')
          .insert(itemsPayload)
          .select('*')

        if (itemsError) {
          throw new Error(itemsError.message)
        }

        await supabase.from('system_logs').insert({
          actor_id: sellerId,
          action: 'invoice_edited',
          entity_type: 'invoice',
          entity_id: editingInvoice.id,
          metadata: {
            short_code: editingInvoice.short_code,
            old_total: editingInvoice.total_amount,
            new_total: totalAmount,
            revision: (updatedRow as Invoice).revision ?? (editingInvoice.revision ?? 1) + 1,
          },
        })

        const fullInvoice: Invoice = {
          ...(updatedRow as Invoice),
          invoice_items: (insertedItems as InvoiceItem[]) ?? [],
          payment_proofs: editingInvoice.payment_proofs ?? [],
        }

        await onCreated(fullInvoice)
        onClose()
        return
      }

      const shortCode = generateShortCode(7)
      const expiresAt = computeExpiryIso(expiryHours)

      const { data: invoiceRow, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          short_code: shortCode,
          seller_id: sellerId,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim() || null,
          subtotal,
          delivery_fee: parsedDelivery,
          discount_amount: parsedDiscount,
          vat_applied: vatApplied,
          vat_rate_snapshot: vatRate,
          vat_amount: vatAmount,
          total_amount: totalAmount,
          status: 'unpaid',
          notes: notes.trim() || null,
          expires_at: expiresAt,
        })
        .select('*')
        .single()

      if (invoiceError || !invoiceRow) {
        throw new Error(invoiceError?.message || 'Failed to create invoice.')
      }

      const itemsPayload = validItems.map((item) => {
        const qty = Number(item.quantity)
        const price = Number(item.unit_price)
        return {
          invoice_id: invoiceRow.id,
          description: item.description.trim(),
          quantity: qty,
          unit_price: price,
          line_total: qty * price,
        }
      })

      const { data: insertedItems, error: itemsError } = await supabase
        .from('invoice_items')
        .insert(itemsPayload)
        .select('*')

      if (itemsError) {
        throw new Error(itemsError.message)
      }

      await supabase.from('system_logs').insert({
        actor_id: sellerId,
        action: 'invoice_created',
        entity_type: 'invoice',
        entity_id: invoiceRow.id,
        metadata: {
          short_code: shortCode,
          total_amount: totalAmount,
          customer_name: customerName.trim(),
        },
      })

      const fullInvoice: Invoice = {
        ...(invoiceRow as Invoice),
        invoice_items: (insertedItems as InvoiceItem[]) ?? [],
        payment_proofs: [],
      }

      await onCreated(fullInvoice)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create invoice.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-gray-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <LoadingOverlay
        open={submitting}
        message={isEditing ? 'Saving invoice changes...' : 'Generating invoice link...'}
      />
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="mb-5 flex items-center justify-between border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {isEditing
                ? `Edit Order Invoice #${editingInvoice?.short_code}`
                : 'Create Order Invoice'}
            </h2>
            <p className="text-xs text-gray-500">
              {isEditing
                ? 'Update unpaid order details while keeping the exact same checkout link'
                : 'Generate a shareable checkout link for WhatsApp, Instagram, or Facebook'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Close create invoice modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Customer Details */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-name" className="mb-1 block text-xs font-semibold text-gray-700">
                Customer Name *
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Chidinma Okafor"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cust-phone" className="mb-1 block text-xs font-semibold text-gray-700">
                Customer Phone / Handle (Optional)
              </label>
              <input
                id="cust-phone"
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 08091234567 or @chidi"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Order Items
              </span>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.key}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50/70 p-2.5"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <label htmlFor={`item-desc-${idx}`} className="sr-only">
                      {`Item ${idx + 1} description`}
                    </label>
                    <input
                      id={`item-desc-${idx}`}
                      type="text"
                      required
                      value={item.description}
                      onChange={(e) => updateItem(item.key, 'description', e.target.value)}
                      placeholder={`Item #${idx + 1} description`}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label htmlFor={`item-qty-${idx}`} className="sr-only">
                      {`Item ${idx + 1} quantity`}
                    </label>
                    <input
                      id={`item-qty-${idx}`}
                      type="number"
                      min={1}
                      required
                      value={item.quantity}
                      onChange={(e) => updateItem(item.key, 'quantity', Number(e.target.value))}
                      placeholder="Qty"
                      aria-label={`Item ${idx + 1} quantity`}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <label htmlFor={`item-price-${idx}`} className="sr-only">
                      {`Item ${idx + 1} unit price`}
                    </label>
                    <input
                      id={`item-price-${idx}`}
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={item.unit_price}
                      onChange={(e) => updateItem(item.key, 'unit_price', e.target.value)}
                      placeholder="₦ Price"
                      aria-label={`Item ${idx + 1} unit price`}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeItemRow(item.key)}
                      disabled={items.length === 1}
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Delivery, Discount, Expiry & VAT */}
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="delivery-fee" className="mb-1 block text-xs font-semibold text-gray-700">
                Delivery Fee (₦)
              </label>
              <input
                id="delivery-fee"
                type="number"
                min={0}
                step="0.01"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="discount-amt" className="mb-1 block text-xs font-semibold text-gray-700">
                Discount (₦)
              </label>
              <input
                id="discount-amt"
                type="number"
                min={0}
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="expiry-select" className="mb-1 block text-xs font-semibold text-gray-700">
                Link Expiration
              </label>
              <select
                id="expiry-select"
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
              >
                {isEditing && <option value="keep">Keep current expiry</option>}
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">
                Apply VAT ({vatRate}%)
              </p>
              <p className="text-xs text-gray-500">
                Uses live platform VAT rate from global settings
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={vatApplied}
              onClick={() => setVatApplied((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                vatApplied ? 'bg-indigo-600' : 'bg-gray-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                  vatApplied ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div>
            <label htmlFor="inv-notes" className="mb-1 block text-xs font-semibold text-gray-700">
              Notes for Customer (Optional)
            </label>
            <textarea
              id="inv-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Dispatch rider leaves at 2 PM once transfer is confirmed."
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {/* Live Summary */}
          <div className="rounded-xl border border-gray-200 bg-gray-900 p-4 text-white">
            <div className="space-y-1 text-xs text-gray-300">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatNaira(subtotal)}</span>
              </div>
              {parsedDelivery > 0 && (
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span className="tabular-nums">{formatNaira(parsedDelivery)}</span>
                </div>
              )}
              {parsedDiscount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatNaira(parsedDiscount)}</span>
                </div>
              )}
              {vatApplied && (
                <div className="flex justify-between">
                  <span>VAT ({vatRate}%)</span>
                  <span className="tabular-nums">{formatNaira(vatAmount)}</span>
                </div>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-gray-700 pt-2.5">
              <span className="text-sm font-semibold">Total Due</span>
              <span className="text-lg font-bold tabular-nums text-white">
                {formatNaira(totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting
                ? isEditing
                  ? 'Saving Changes...'
                  : 'Generating Link...'
                : isEditing
                  ? 'Save Invoice Changes'
                  : 'Generate Invoice Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
