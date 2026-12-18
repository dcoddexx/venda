import { expect, test } from '@playwright/test'
import { ensureFixtures } from './helpers/fixtures'
import { getTestCredentials, loginViaUI, parseNairaText } from './helpers/auth'
import { cleanupTestVendorInvoices } from './helpers/cleanup'

const fixtures = ensureFixtures()

test.describe('Module 4: Public Checkout & Vendor Payment Verification', () => {
  test('mobile checkout, receipt validation, upload, vendor confirmation, KPI update, and paid lock', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword } = getTestCredentials()

    const vendorCtx = await browser.newContext({
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    const buyerCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ['clipboard-read', 'clipboard-write'],
    })

    const vendorPage = await vendorCtx.newPage()
    const buyerPage = await buyerCtx.newPage()

    try {
      // 1. Vendor creates a fresh unpaid invoice
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)

      // Capture initial Total Revenue Paid KPI
      const revenueValue = vendorPage.getByTestId('kpi-total-revenue')
      await expect(revenueValue).toBeVisible()
      const initialRevenueText = (await revenueValue.textContent()) ?? '₦0.00'
      const initialRevenue = parseNairaText(initialRevenueText)

      const customerName = `Chidinma Buyer ${Date.now()}`
      const itemPrice = 15000

      await vendorPage.getByRole('button', { name: 'Create Invoice' }).click()
      await vendorPage.getByLabel('Customer Name *').fill(customerName)
      await vendorPage.getByPlaceholder('Item #1 description').fill('Leather Sandals')
      await vendorPage.getByLabel('Item 1 quantity').fill('1')
      await vendorPage.getByLabel('Item 1 unit price').fill(String(itemPrice))
      await vendorPage.getByRole('button', { name: 'Generate Invoice Link' }).click()

      await expect(
        vendorPage.getByRole('heading', { name: /Invoice #[A-Z0-9]+ Ready to Share/i })
      ).toBeVisible({ timeout: 20_000 })

      await vendorPage.getByRole('button', { name: /Copy Link/i }).click()
      const checkoutUrl = await vendorPage.evaluate(() =>
        navigator.clipboard.readText()
      )
      const shortCode = checkoutUrl.split('/i/')[1]
      expect(shortCode).toMatch(/^[A-Z0-9]{7}$/)

      // 2. Unauthenticated mobile buyer opens /i/:shortCode
      await buyerPage.goto(`/i/${shortCode}`)
      await expect(buyerPage.getByText(customerName)).toBeVisible({
        timeout: 15_000,
      })

      // Confirm no horizontal overflow at 390x844
      const noOverflow = await buyerPage.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
      expect(noOverflow).toBe(true)

      // Confirm only this single invoice + seller payout info is visible
      await expect(buyerPage.getByText(`Invoice #${shortCode}`)).toBeVisible()
      await expect(buyerPage.getByText('Pay via Bank Transfer')).toBeVisible()

      // Copy Account Number button works
      const copyAcctBtn = buyerPage.getByRole('button', { name: 'Copy', exact: true })
      if ((await copyAcctBtn.count()) > 0) {
        await copyAcctBtn.click()
        await expect(buyerPage.getByText('Copied')).toBeVisible()
      }

      // 3. Receipt validation: empty/whitespace sender name, >2MB image, .txt file
      const senderInput = buyerPage.getByLabel('Sender Account Name *')
      const receiptFileInput = buyerPage.locator('input[type="file"]')
      const submitProofBtn = buyerPage.getByRole('button', {
        name: 'Submit Payment Proof',
      })

      // Whitespace sender name
      await senderInput.fill('   ')
      await submitProofBtn.click()
      await expect(
        buyerPage.getByText('Please enter the bank account sender name.')
      ).toBeVisible()

      // Oversized >2MB receipt
      await senderInput.fill('Chidinma Okafor')
      await receiptFileInput.setInputFiles(fixtures.oversizedReceipt)
      await expect(
        buyerPage.getByText('Receipt file must be 2MB or smaller.')
      ).toBeVisible()

      // Invalid .txt file
      await receiptFileInput.setInputFiles(fixtures.invalidTxt)
      await expect(
        buyerPage.getByText(
          'Please upload an image screenshot (PNG, JPG, WebP) or PDF receipt.'
        )
      ).toBeVisible()

      // 4. Upload valid <2MB receipt screenshot
      await receiptFileInput.setInputFiles(fixtures.validReceipt)
      await submitProofBtn.click()

      await expect(
        buyerPage.getByRole('heading', { name: 'Receipt Submitted!' })
      ).toBeVisible({ timeout: 20_000 })
      await expect(buyerPage.getByText('Pending Review')).toBeVisible()

      // 5. Vendor refreshes dashboard, sees Receipt Uploaded, Edit is disabled, opens ReceiptReviewModal, confirms payment
      await vendorPage.reload()
      const row = vendorPage.getByTestId(`invoice-row-${shortCode}`)
      await expect(row).toBeVisible({ timeout: 15_000 })
      await expect(row).toContainText('Receipt Uploaded')
      await row
        .getByRole('button', { name: `More actions for ${shortCode}` })
        .click()
      await expect(
        vendorPage.getByRole('menuitem', { name: `Edit invoice ${shortCode}` })
      ).toBeDisabled()
      await vendorPage.keyboard.press('Escape')

      await row.getByRole('button', { name: 'Review Receipt' }).click()
      await expect(
        vendorPage.getByRole('heading', {
          name: new RegExp(`Payment Proof — #${shortCode}`),
        })
      ).toBeVisible()
      await expect(vendorPage.getByText('Chidinma Okafor')).toBeVisible()
      await expect(
        vendorPage.locator('img[alt*="Chidinma Okafor"]')
      ).toBeVisible()

      await vendorPage.getByRole('button', { name: 'Confirm Payment' }).click()

      // Verify status flips to Paid, Edit remains disabled, & KPI Total Revenue Paid updates
      await expect(row).toContainText('Paid', { timeout: 15_000 })
      await row
        .getByRole('button', { name: `More actions for ${shortCode}` })
        .click()
      await expect(
        vendorPage.getByRole('menuitem', { name: `Edit invoice ${shortCode}` })
      ).toBeDisabled()
      await vendorPage.keyboard.press('Escape')
      const updatedRevenueText = (await revenueValue.textContent()) ?? '₦0.00'
      const updatedRevenue = parseNairaText(updatedRevenueText)
      expect(updatedRevenue).toBeGreaterThanOrEqual(initialRevenue + itemPrice)

      // 6. Buyer reloads /i/:shortCode and cannot submit another receipt
      await buyerPage.reload()
      await expect(
        buyerPage.getByRole('heading', { name: 'Payment Confirmed' })
      ).toBeVisible({ timeout: 15_000 })
      await expect(
        buyerPage.getByRole('button', { name: 'Submit Payment Proof' })
      ).toHaveCount(0)
    } finally {
      await vendorCtx.close()
      await buyerCtx.close()
      await cleanupTestVendorInvoices()
    }
  })
})
