import { expect, test } from '@playwright/test'
import { getTestCredentials, loginViaUI } from './helpers/auth'
import { cleanupTestVendorInvoices } from './helpers/cleanup'

test.describe('Module 5: Admin Portal, Security Triggers & Global Settings', () => {
  test('non-admin vendor is redirected away from /admin and blocked from escalating privileges via Supabase REST', async ({
    page,
  }) => {
    const { vendorEmail, vendorPassword } = getTestCredentials()
    await loginViaUI(page, vendorEmail, vendorPassword)

    // UI route guard redirects non-admin away from /admin
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/dashboard/)

    // Attempt privilege escalation via authenticated Supabase REST API from browser context
    const supabaseUrl = process.env.VITE_SUPABASE_URL
    const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY

    if (supabaseUrl && supabaseAnonKey) {
      const escalationResults = await page.evaluate(
        async ({ url, anonKey }) => {
          // Extract Supabase auth token from localStorage
          const storageKey = Object.keys(localStorage).find(
            (k) => k.startsWith('sb-') && k.endsWith('-auth-token')
          )
          if (!storageKey) {
            return { error: 'No auth token found in localStorage' }
          }
          const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}')
          const accessToken = parsed?.access_token
          const userId = parsed?.user?.id

          if (!accessToken || !userId) {
            return { error: 'Invalid session payload' }
          }

          const headers = {
            apikey: anonKey,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          }

          const tryUpdate = async (body: Record<string, unknown>) => {
            const res = await fetch(`${url}/rest/v1/profiles?id=eq.${userId}`, {
              method: 'PATCH',
              headers,
              body: JSON.stringify(body),
            })
            const data = await res.json().catch(() => null)
            return { status: res.status, ok: res.ok, data }
          }

          const roleRes = await tryUpdate({ role: 'admin' })
          const tierRes = await tryUpdate({ plan_tier: 'pro' })
          const countRes = await tryUpdate({ invoices_created: 0 })

          return { roleRes, tierRes, countRes }
        },
        { url: supabaseUrl, anonKey: supabaseAnonKey }
      )

      expect('error' in escalationResults).toBe(false)
      if (!('error' in escalationResults)) {
        expect(escalationResults.roleRes.ok).toBe(false)
        expect(escalationResults.tierRes.ok).toBe(false)
        expect(escalationResults.countRes.ok).toBe(false)
      }
    }
  })

  test('admin views system_logs, updates vat_rate (with 7.5% snapshot preserved on old invoices), and toggles vendor plan_tier', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const adminCtx = await browser.newContext()
    const vendorCtx = await browser.newContext({
      permissions: ['clipboard-read', 'clipboard-write'],
    })

    const adminPage = await adminCtx.newPage()
    const vendorPage = await vendorCtx.newPage()

    let originalVat = '7.5'
    let vatChanged = false
    let toggledPlan = false

    try {
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      await loginViaUI(adminPage, adminEmail, adminPassword)

      // 1. Vendor creates an older invoice at current VAT (7.5%) to verify snapshot preservation
      await vendorPage.getByRole('button', { name: 'Create Invoice' }).click()
      await vendorPage.getByLabel('Customer Name *').fill(`Old VAT ${Date.now()}`)
      await vendorPage.getByPlaceholder('Item #1 description').fill('Snapshot Item')
      await vendorPage.getByLabel('Item 1 quantity').fill('1')
      await vendorPage.getByLabel('Item 1 unit price').fill('10000')
      await vendorPage.getByRole('switch').click()
      await vendorPage.getByRole('button', { name: 'Generate Invoice Link' }).click()
      await expect(
        vendorPage.getByRole('heading', { name: /Invoice #[A-Z0-9]+ Ready to Share/i })
      ).toBeVisible({ timeout: 20_000 })
      await vendorPage.getByRole('button', { name: /Copy Link/i }).click()
      const oldUrl = await vendorPage.evaluate(() => navigator.clipboard.readText())
      const oldShortCode = oldUrl.split('/i/')[1]

      // 2. Admin opens /admin and checks System Audit Logs
      await adminPage.goto('/admin')
      await expect(
        adminPage.getByRole('heading', { name: 'Venda Admin Portal' })
      ).toBeVisible()

      await adminPage.getByRole('button', { name: 'System Audit Logs' }).click()
      await expect(
        adminPage.getByRole('heading', { name: /System Audit Logs/i })
      ).toBeVisible()
      await expect(adminPage.getByText('invoice_created').first()).toBeVisible()

      // 3. Admin temporarily changes vat_rate from 7.5 to 10
      await adminPage.getByRole('button', { name: 'Overview & Settings' }).click()
      const vatInput = adminPage.getByLabel('VAT Rate (%)')
      await expect(vatInput).toBeVisible()
      originalVat = await vatInput.inputValue()

      await vatInput.fill('10')
      await adminPage.getByRole('button', { name: 'Save Global Settings' }).click()
      await expect(adminPage.getByText('Global settings updated.')).toBeVisible()
      vatChanged = true

      // Vendor reloads and creates a new invoice -> uses 10% VAT
      await vendorPage.reload()
      await vendorPage.getByRole('button', { name: 'Create Invoice' }).click()
      await expect(vendorPage.getByText('Apply VAT (10%)')).toBeVisible()

      await vendorPage.getByLabel('Customer Name *').fill(`New VAT ${Date.now()}`)
      await vendorPage.getByPlaceholder('Item #1 description').fill('New Rate Item')
      await vendorPage.getByLabel('Item 1 quantity').fill('1')
      await vendorPage.getByLabel('Item 1 unit price').fill('10000')
      await vendorPage.getByRole('switch').click()

      // 10,000 + 10% (1,000) = ₦11,000.00
      await expect(vendorPage.getByText('₦11,000.00').first()).toBeVisible()
      await vendorPage.getByRole('button', { name: 'Generate Invoice Link' }).click()
      await expect(
        vendorPage.getByRole('heading', { name: /Invoice #[A-Z0-9]+ Ready to Share/i })
      ).toBeVisible({ timeout: 20_000 })

      // Older invoice still retains its 7.5% snapshot
      await vendorPage.goto(`/i/${oldShortCode}`)
      await expect(vendorPage.getByText(/VAT \(7\.5%\)/)).toBeVisible({
        timeout: 15_000,
      })

      // 4. Admin toggles vendor plan_tier from free -> pro and back in finally
      await adminPage.getByRole('button', { name: 'User Management' }).click()
      await adminPage
        .getByPlaceholder('Search store name, email, phone...')
        .fill(vendorEmail)

      const vendorRow = adminPage.locator('tr', { hasText: vendorEmail }).first()
      await expect(vendorRow).toBeVisible()
      const tierBtn = vendorRow.getByRole('button', { name: /FREE|PRO/i })
      const initialTierText = (await tierBtn.textContent()) ?? ''

      await tierBtn.click()
      toggledPlan = true

      if (initialTierText.includes('FREE')) {
        await expect(tierBtn).toContainText('PRO')
      } else {
        await expect(tierBtn).toContainText('FREE')
      }
    } finally {
      try {
        if (vatChanged) {
          await adminPage.goto('/admin')
          await adminPage.getByRole('button', { name: 'Overview & Settings' }).click()
          const vatInput = adminPage.getByLabel('VAT Rate (%)')
          await expect(vatInput).toBeVisible()
          await vatInput.fill(originalVat || '7.5')
          await adminPage.getByRole('button', { name: 'Save Global Settings' }).click()
          await expect(adminPage.getByText('Global settings updated.')).toBeVisible()
        }

        if (toggledPlan) {
          await adminPage.goto('/admin')
          await adminPage.getByRole('button', { name: 'User Management' }).click()
          await adminPage
            .getByPlaceholder('Search store name, email, phone...')
            .fill(vendorEmail)
          const vendorRow = adminPage.locator('tr', { hasText: vendorEmail }).first()
          const tierBtn = vendorRow.getByRole('button', { name: /FREE|PRO/i })
          await tierBtn.click()
        }
      } catch (cleanupErr) {
        console.error('Admin test cleanup failed:', cleanupErr)
      }

      await adminCtx.close()
      await vendorCtx.close()
      await cleanupTestVendorInvoices()
    }
  })
})
