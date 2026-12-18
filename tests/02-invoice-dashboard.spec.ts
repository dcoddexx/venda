import { expect, test } from '@playwright/test'
import { getTestCredentials, loginViaUI } from './helpers/auth'
import { cleanupTestVendorInvoices } from './helpers/cleanup'

test.describe('Module 3: Vendor Invoice Dashboard & Order Builder', () => {
  test.afterAll(async () => {
    await cleanupTestVendorInvoices()
  })

  test('creates multi-item invoice with delivery, discount, VAT and verifies math, Copy Link, and WhatsApp share', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { vendorEmail, vendorPassword } = getTestCredentials()
    await loginViaUI(page, vendorEmail, vendorPassword)

    // Ensure vendor has room to create an invoice (if at free limit, test handles gracefully)
    await page.getByRole('button', { name: 'Create Invoice' }).click()
    await expect(
      page.getByRole('heading', { name: 'Create Order Invoice' })
    ).toBeVisible()

    const customerName = `Adebayo Test ${Date.now()}`
    await page.getByLabel('Customer Name *').fill(customerName)

    // Item 1: 2 x 10,000 = 20,000
    await page.getByPlaceholder('Item #1 description').fill('Ankara Tote Bag')
    await page.getByLabel('Item 1 quantity').fill('2')
    await page.getByLabel('Item 1 unit price').fill('10000')

    // Add Item 2: 1 x 5,000 = 5,000 (Subtotal = 25,000)
    await page.getByRole('button', { name: 'Add Item' }).click()
    await page.getByPlaceholder('Item #2 description').fill('Silk Headwrap')
    await page.getByLabel('Item 2 quantity').fill('1')
    await page.getByLabel('Item 2 unit price').fill('5000')

    // Delivery = 2,000, Discount = 5,000 -> Discounted subtotal = 20,000
    await page.getByLabel('Delivery Fee (₦)').fill('2000')
    await page.getByLabel('Discount (₦)').fill('5000')

    // Read live VAT rate from toggle label: "Apply VAT (7.5%)"
    const vatLabel = await page.getByText(/Apply VAT \(\d+(\.\d+)?%\)/).textContent()
    const rateMatch = vatLabel?.match(/Apply VAT \((\d+(?:\.\d+)?)%\)/)
    const vatRate = rateMatch ? Number(rateMatch[1]) : 7.5

    // Toggle VAT ON
    await page.getByRole('switch').click()

    const expectedVat = Math.round(((20_000 * vatRate) / 100) * 100) / 100
    const expectedTotal = 20_000 + 2_000 + expectedVat
    const formattedExpectedTotal = new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(expectedTotal)

    await expect(
      page.getByText(`₦${formattedExpectedTotal}`).first()
    ).toBeVisible()

    await page.getByRole('button', { name: 'Generate Invoice Link' }).click()

    // Copy & Share Panel appears
    const shareHeading = page.getByRole('heading', {
      name: /Invoice #[A-Z0-9]+ Ready to Share/i,
    })
    await expect(shareHeading).toBeVisible({ timeout: 20_000 })

    // Copy Link writes /i/:shortCode to clipboard
    await page.getByRole('button', { name: /Copy Link/i }).click()
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboardText).toMatch(/\/i\/[A-Z0-9]{7}$/)

    // WhatsApp Share link contains wa.me/?text= with ₦ total and checkout URL
    const waLink = page.getByRole('link', { name: /Share to WhatsApp/i })
    const waHref = await waLink.getAttribute('href')
    expect(waHref).toBeTruthy()
    expect(waHref).toContain('https://wa.me/?text=')
    const decodedWa = decodeURIComponent(waHref ?? '')
    expect(decodedWa).toContain(`₦${formattedExpectedTotal}`)
    expect(decodedWa).toContain(clipboardText)

    // Verify invoice appears in Dashboard list with matching total
    const shortCode = clipboardText.split('/i/')[1]
    const invoiceRow = page.getByTestId(`invoice-row-${shortCode}`)
    await expect(invoiceRow).toBeVisible()
    await expect(invoiceRow).toContainText(`₦${formattedExpectedTotal}`)

    // Reload /dashboard and verify permanent row link actions persist
    await page.reload()
    const persistedRow = page.getByTestId(`invoice-row-${shortCode}`)
    await expect(persistedRow).toBeVisible({ timeout: 15_000 })
    await expect(
      persistedRow.getByRole('button', { name: `Copy link for ${shortCode}` })
    ).toBeVisible()
    await expect(
      persistedRow.getByRole('link', { name: `WhatsApp share ${shortCode}` })
    ).toBeVisible()

    // Open More menu to verify Open Link and Edit Invoice actions
    const moreBtn = persistedRow.getByRole('button', {
      name: `More actions for ${shortCode}`,
    })
    await moreBtn.click()
    await expect(
      page.getByRole('menuitem', { name: `Open link for ${shortCode}` })
    ).toBeVisible()

    // Edit the unpaid invoice while keeping the same short_code
    await page
      .getByRole('menuitem', { name: `Edit invoice ${shortCode}` })
      .click()
    await expect(
      page.getByRole('heading', { name: `Edit Order Invoice #${shortCode}` })
    ).toBeVisible()
    await page.getByLabel('Delivery Fee (₦)').fill('3500')
    await page.getByRole('button', { name: 'Save Invoice Changes' }).click()
    await expect(persistedRow).toContainText('Updated', { timeout: 15_000 })

    const updatedExpectedTotal = 20_000 + 3_500 + expectedVat
    const formattedUpdatedTotal = new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(updatedExpectedTotal)

    // Verify public checkout link displays updated total & Updated badge
    await page.goto(`/i/${shortCode}`)
    await expect(page.getByText(customerName)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(`₦${formattedUpdatedTotal}`).first()).toBeVisible()
    await expect(page.getByTestId('invoice-updated-badge')).toBeVisible()

    // Cancel the unpaid invoice via More menu -> Cancel Invoice modal
    await page.goto('/dashboard')
    const rowToCancel = page.getByTestId(`invoice-row-${shortCode}`)
    await expect(rowToCancel).toBeVisible({ timeout: 15_000 })
    await rowToCancel
      .getByRole('button', { name: `More actions for ${shortCode}` })
      .click()
    await page
      .getByRole('menuitem', { name: `Cancel invoice ${shortCode}` })
      .click()
    await expect(
      page.getByRole('heading', { name: `Cancel Invoice #${shortCode}?` })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Confirm Cancel Invoice' }).click()
    await expect(rowToCancel).toContainText('Cancelled', { timeout: 15_000 })
  })

  test('hard reload works cleanly on /dashboard, /settings, /i/:shortCode, /reset-password, and /admin without 404s', async ({
    page,
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    await loginViaUI(page, vendorEmail, vendorPassword)

    // Grab an existing shortCode from dashboard if present
    const firstCodeEl = page.locator('span.font-mono', { hasText: /^#[A-Z0-9]{7}$/ }).first()
    const codeText = (await firstCodeEl.count()) > 0 ? await firstCodeEl.textContent() : null
    const shortCode = codeText ? codeText.replace('#', '').trim() : 'TEST123'

    await page.reload()
    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByRole('button', { name: 'Create Invoice' })).toBeVisible()

    await page.goto('/settings')
    await page.reload()
    await expect(page).toHaveURL(/\/settings/)
    await expect(page.getByRole('heading', { name: /Store & Bank Settings/i })).toBeVisible()

    await page.goto(`/i/${shortCode}`)
    await page.reload()
    await expect(page).toHaveURL(new RegExp(`/i/${shortCode}`))

    await page.goto('/reset-password')
    await page.reload()
    await expect(page).toHaveURL(/\/reset-password/)
    await expect(page.getByRole('heading', { name: /Set a new password/i })).toBeVisible()

    // Admin hard reload check in isolated admin context
    const adminCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    try {
      await loginViaUI(adminPage, adminEmail, adminPassword)
      await adminPage.goto('/admin')
      await adminPage.reload()
      await expect(adminPage).toHaveURL(/\/admin/)
      await expect(adminPage.getByRole('heading', { name: /Venda Admin Portal/i })).toBeVisible()
    } finally {
      await adminCtx.close()
    }
  })

  test('free-tier limit blocks invoice creation past free_invoice_limit and shows Upgrade modal', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const adminCtx = await browser.newContext()
    const vendorCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    const vendorPage = await vendorCtx.newPage()

    let originalLimit = '5'
    let limitChanged = false

    try {
      // Ensure vendor has at least 1 invoice first so free_invoice_limit=1 triggers UpgradeModal
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      const allTab = vendorPage.getByRole('button', { name: /^All\b/i })
      await expect(allTab).toBeVisible()
      const allText = (await allTab.textContent()) ?? ''
      if (allText.includes('0')) {
        await vendorPage.getByRole('button', { name: 'Create Invoice' }).click()
        await vendorPage.getByLabel('Customer Name *').fill(`Limit Seed ${Date.now()}`)
        await vendorPage.getByPlaceholder('Item #1 description').fill('Seed Item')
        await vendorPage.getByLabel('Item 1 quantity').fill('1')
        await vendorPage.getByLabel('Item 1 unit price').fill('1000')
        await vendorPage.getByRole('button', { name: 'Generate Invoice Link' }).click()
        await expect(
          vendorPage.getByRole('heading', { name: /Invoice #[A-Z0-9]+ Ready to Share/i })
        ).toBeVisible({ timeout: 20_000 })
      }

      // Admin temporarily sets free_invoice_limit = 1
      await loginViaUI(adminPage, adminEmail, adminPassword)
      await adminPage.goto('/admin')
      await adminPage.getByRole('button', { name: 'Overview & Settings' }).click()
      const limitInput = adminPage.getByLabel('Free Invoice Limit')
      await expect(limitInput).toBeVisible()
      originalLimit = await limitInput.inputValue()

      await limitInput.fill('1')
      await adminPage.getByRole('button', { name: 'Save Global Settings' }).click()
      await expect(adminPage.getByText('Global settings updated.')).toBeVisible()
      limitChanged = true

      // Vendor reloads so updated appSettings take effect, then clicks Create Invoice
      await vendorPage.reload()
      await vendorPage.getByRole('button', { name: 'Create Invoice' }).click()

      await expect(
        vendorPage.getByRole('heading', { name: 'Free Invoice Limit Reached' })
      ).toBeVisible()
      await expect(
        vendorPage.getByRole('heading', { name: 'Create Order Invoice' })
      ).toHaveCount(0)

      await vendorPage.getByRole('button', { name: 'Maybe Later' }).click()
    } finally {
      if (limitChanged) {
        try {
          await adminPage.goto('/admin')
          await adminPage.getByRole('button', { name: 'Overview & Settings' }).click()
          await adminPage.getByLabel('Free Invoice Limit').fill(originalLimit || '5')
          await adminPage.getByRole('button', { name: 'Save Global Settings' }).click()
          await expect(adminPage.getByText('Global settings updated.')).toBeVisible()
        } catch (cleanupErr) {
          console.error('Failed to restore free_invoice_limit:', cleanupErr)
        }
      }

      await adminCtx.close()
      await vendorCtx.close()
      await cleanupTestVendorInvoices()
    }
  })
})
