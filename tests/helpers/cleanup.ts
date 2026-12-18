import { createClient } from '@supabase/supabase-js'

const TEST_CUSTOMER_PREFIXES = [
  'Adebayo Test %',
  'Limit Seed %',
  'Chidinma Buyer %',
  'Old VAT %',
  'New VAT %',
]

function extractStoragePathFromUrl(url: string, bucket: string): string | null {
  try {
    const marker = `/storage/v1/object/public/${bucket}/`
    const idx = url.indexOf(marker)
    if (idx === -1) return null
    const rel = url.slice(idx + marker.length).split('?')[0]
    return decodeURIComponent(rel)
  } catch {
    return null
  }
}

export interface CleanupOptions {
  shortCodes?: string[]
}

/**
 * Safely cleans up Playwright-created test invoices, items, payment proofs,
 * and receipt storage files for the dedicated test vendor account, then
 * recalculates profiles.invoices_created to match remaining rows.
 *
 * Skips gracefully if SUPABASE_SERVICE_ROLE_KEY or PLAYWRIGHT_TEST_VENDOR_EMAIL
 * is not configured.
 */
export async function cleanupTestVendorInvoices(
  options: CleanupOptions = {}
): Promise<void> {
  const supabaseUrl =
    process.env.PLAYWRIGHT_SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const testVendorEmail = process.env.PLAYWRIGHT_TEST_VENDOR_EMAIL

  if (!supabaseUrl || !serviceRoleKey || !testVendorEmail) {
    console.log(
      '[cleanup] Skipping Supabase test cleanup: SUPABASE_SERVICE_ROLE_KEY, PLAYWRIGHT_TEST_VENDOR_EMAIL, or Supabase URL is not set.'
    )
    return
  }

  const normalizedEmail = testVendorEmail.trim().toLowerCase()
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    console.warn('[cleanup] Refusing to run: invalid PLAYWRIGHT_TEST_VENDOR_EMAIL.')
    return
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // 1. Resolve the single test vendor strictly by exact email match
  const { data: vendorProfile, error: profErr } = await adminClient
    .from('profiles')
    .select('id, email, role')
    .eq('email', normalizedEmail)
    .maybeSingle()

  if (profErr || !vendorProfile) {
    console.warn(
      `[cleanup] Could not find profile for ${normalizedEmail}: ${profErr?.message ?? 'not found'}`
    )
    return
  }

  if (vendorProfile.role === 'admin') {
    console.warn(
      `[cleanup] Refusing to clean up invoices for admin account (${normalizedEmail}).`
    )
    return
  }

  const sellerId = vendorProfile.id as string

  // 2. Find matching test invoices strictly scoped to seller_id
  const invoiceIds = new Set<string>()

  for (const pattern of TEST_CUSTOMER_PREFIXES) {
    const { data: matched } = await adminClient
      .from('invoices')
      .select('id')
      .eq('seller_id', sellerId)
      .ilike('customer_name', pattern)

    for (const row of matched ?? []) {
      invoiceIds.add((row as { id: string }).id)
    }
  }

  if (options.shortCodes && options.shortCodes.length > 0) {
    const { data: byCodes } = await adminClient
      .from('invoices')
      .select('id')
      .eq('seller_id', sellerId)
      .in('short_code', options.shortCodes)

    for (const row of byCodes ?? []) {
      invoiceIds.add((row as { id: string }).id)
    }
  }

  const idsToDelete = Array.from(invoiceIds)

  if (idsToDelete.length > 0) {
    // 3. Collect receipt storage paths before deleting payment_proofs
    const { data: proofs } = await adminClient
      .from('payment_proofs')
      .select('id, receipt_url')
      .in('invoice_id', idsToDelete)

    const storagePaths = (proofs ?? [])
      .map((p) => extractStoragePathFromUrl((p as { receipt_url: string }).receipt_url, 'receipts'))
      .filter((p): p is string => Boolean(p))

    if (storagePaths.length > 0) {
      await adminClient.storage.from('receipts').remove(storagePaths)
    }

    // 4. Delete payment_proofs, invoice_items, and invoices
    await adminClient.from('payment_proofs').delete().in('invoice_id', idsToDelete)
    await adminClient.from('invoice_items').delete().in('invoice_id', idsToDelete)
    await adminClient
      .from('invoices')
      .delete()
      .eq('seller_id', sellerId)
      .in('id', idsToDelete)
  }

  // 5. Recalculate profiles.invoices_created as exact remaining count
  const { count: remainingCount } = await adminClient
    .from('invoices')
    .select('*', { count: 'exact', head: true })
    .eq('seller_id', sellerId)

  await adminClient
    .from('profiles')
    .update({ invoices_created: remainingCount ?? 0 })
    .eq('id', sellerId)

  console.log(
    `[cleanup] Removed ${idsToDelete.length} test invoice(s) for ${normalizedEmail}; remaining invoices_created = ${remainingCount ?? 0}.`
  )
}
