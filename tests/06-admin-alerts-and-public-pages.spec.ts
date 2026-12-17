import { expect, test } from '@playwright/test'
import { getTestCredentials, loginViaUI } from './helpers/auth'

test.describe('Batch 3: Hero Refinement, Loading Overlay, Public Pages & Admin Tab Alerts', () => {
  test('home page removes generic glowing pill eyebrow', async ({ page }) => {
    await page.goto('/')
    await expect(
      page.getByText(/Built for Nigerian Social Vendors/i)
    ).toHaveCount(0)
    await expect(
      page.getByText(/Invoice Links for Direct Bank Transfers/i)
    ).toBeVisible()
  })

  test('public pages (/pricing, /about, /contact, /privacy, /terms) load cleanly on desktop and 390x844 mobile with index,follow', async ({
    page,
  }) => {
    const publicRoutes = ['/pricing', '/about', '/contact', '/privacy', '/terms']

    for (const route of publicRoutes) {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(route)

      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'index, follow'
      )

      const desktopNoOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
      expect(desktopNoOverflow, `Desktop overflow on ${route}`).toBe(true)

      await page.setViewportSize({ width: 390, height: 844 })
      const mobileNoOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
      expect(mobileNoOverflow, `Mobile overflow on ${route}`).toBe(true)
    }
  })

  test('centered blurred loading overlay does not trap user on invalid login attempt', async ({
    page,
  }) => {
    await page.goto('/login')
    await page.getByLabel('Email address').fill('invalid-user@example.com')
    await page.getByLabel('Password', { exact: true }).fill('WrongPass123!')
    await page.getByRole('button', { name: 'Sign in' }).click()

    // Error appears and overlay is dismissed
    await expect(
      page.locator('div.bg-red-50')
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('loading-overlay')).toHaveCount(0)
  })

  test('vendor support ticket triggers Admin Support tab red attention badge and clears on open', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const vendorCtx = await browser.newContext()
    const adminCtx = await browser.newContext()
    const vendorPage = await vendorCtx.newPage()
    const adminPage = await adminCtx.newPage()

    const subject = `Batch3 Alert ${Date.now()}`

    try {
      await loginViaUI(adminPage, adminEmail, adminPassword)
      await adminPage.goto('/admin')
      await expect(
        adminPage.getByRole('heading', { name: 'Venda Admin Portal' })
      ).toBeVisible()

      // Vendor creates support ticket
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      await vendorPage.goto('/support')
      await vendorPage.getByRole('button', { name: 'New Support Ticket' }).click()
      await vendorPage.getByLabel('Subject *').fill(subject)
      await vendorPage
        .getByLabel('Message *')
        .fill('Testing admin alert tab attention badge.')
      await vendorPage.getByRole('button', { name: 'Submit Ticket' }).click()

      await expect(
        vendorPage.getByRole('heading', { name: subject })
      ).toBeVisible({ timeout: 15_000 })

      // Admin sees red attention badge on Support Inbox tab & unread alert in bell
      const supportBadge = adminPage.getByTestId('admin-tab-badge-support')
      await expect(supportBadge).toBeVisible({ timeout: 15_000 })

      await adminPage.getByTestId('notification-bell-btn').click()
      await expect(
        adminPage.getByTestId('notification-panel').getByText(subject)
      ).toBeVisible({ timeout: 15_000 })
      await adminPage.getByRole('button', { name: 'Close notifications' }).click()

      // Clicking Support Inbox tab clears the unread support category badge
      await adminPage.getByTestId('admin-tab-support').click()
      await expect(supportBadge).toHaveCount(0, { timeout: 15_000 })
    } finally {
      await vendorCtx.close()
      await adminCtx.close()
    }
  })
})
