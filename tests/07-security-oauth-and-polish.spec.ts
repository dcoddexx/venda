import { expect, test } from '@playwright/test'
import { getTestCredentials, loginViaUI } from './helpers/auth'

test.describe('Batch 4: Brand Logo Navigation, OAuth, WebView Banner & 2FA Security UI', () => {
  test('clicking Venda BrandLogo from /pricing and /login navigates back to /', async ({
    page,
  }) => {
    await page.goto('/pricing')
    await page.getByRole('link', { name: 'Venda home' }).click()
    await expect(page).toHaveURL(/\/$/)

    await page.goto('/login')
    await page.getByRole('link', { name: 'Venda home' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('/login and /register render Continue with Google cleanly at 390x844 mobile with zero horizontal overflow', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    const page = await ctx.newPage()

    try {
      for (const route of ['/login', '/register']) {
        await page.goto(route)
        await expect(
          page.getByRole('button', { name: 'Continue with Google' })
        ).toBeVisible()

        const noOverflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth
        )
        expect(noOverflow, `Mobile overflow on ${route}`).toBe(true)
      }
    } finally {
      await ctx.close()
    }
  })

  test('Instagram in-app browser shows InAppBrowserBanner and blocks Google OAuth dead-end', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 Instagram 302.0.0.23.109',
      viewport: { width: 390, height: 844 },
    })
    const page = await ctx.newPage()

    try {
      await page.goto('/login')
      const banner = page.getByTestId('in-app-browser-banner')
      await expect(banner).toBeVisible()
      await expect(banner).toContainText("Instagram's built-in browser")

      await page.getByRole('button', { name: 'Continue with Google' }).click()
      await expect(page).toHaveURL(/\/login/)
      await expect(banner).toHaveClass(/border-amber-500/)
    } finally {
      await ctx.close()
    }
  })

  test('/settings renders MfaSecurityCard cleanly at 390x844 mobile with zero horizontal overflow', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword } = getTestCredentials()
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    const page = await ctx.newPage()

    try {
      await loginViaUI(page, vendorEmail, vendorPassword)
      await page.goto('/settings')

      const mfaCard = page.getByTestId('mfa-security-card')
      await expect(mfaCard).toBeVisible({ timeout: 15_000 })
      await expect(
        mfaCard.getByRole('heading', {
          name: /Security & Two-Factor Authentication/i,
        })
      ).toBeVisible()

      const noOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
      expect(noOverflow).toBe(true)
    } finally {
      await ctx.close()
    }
  })

  test('/admin remains accessible to unenrolled CI admin while displaying dismissible 2FA reminder', async ({
    page,
  }) => {
    const { adminEmail, adminPassword } = getTestCredentials()
    await loginViaUI(page, adminEmail, adminPassword)

    await page.goto('/admin')
    await expect(
      page.getByRole('heading', { name: 'Venda Admin Portal' })
    ).toBeVisible({ timeout: 15_000 })

    const reminder = page.getByTestId('admin-mfa-reminder')
    await expect(reminder).toBeVisible()
    await page.getByRole('button', { name: 'Dismiss 2FA reminder' }).click()
    await expect(reminder).toHaveCount(0)
  })
})
