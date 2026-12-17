import { expect, test } from '@playwright/test'
import { ensureFixtures } from './helpers/fixtures'
import { getTestCredentials, loginViaUI } from './helpers/auth'

const fixtures = ensureFixtures()

test.describe('Module 1 & 2: Auth, Password Criteria, Onboarding & Navbar Presence', () => {
  test('unauthenticated access to /dashboard and /settings redirects to /login', async ({
    page,
  }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)

    await page.goto('/settings')
    await expect(page).toHaveURL(/\/login/)
  })

  test('register page enforces progressive green password criteria before enabling submit', async ({
    page,
  }) => {
    await page.goto('/register')

    await page.getByLabel('Email address').fill('new-vendor-check@example.com')
    const passwordInput = page.getByLabel('Password', { exact: true })
    const confirmInput = page.getByLabel('Confirm password')
    const submitBtn = page.getByRole('button', { name: 'Create Account' })

    const minLengthItem = page.locator('li', { hasText: 'Minimum 8 characters' })
    const uppercaseItem = page.locator('li', {
      hasText: 'At least 1 uppercase letter (A-Z)',
    })
    const numberItem = page.locator('li', { hasText: 'At least 1 number (0-9)' })
    const specialItem = page.locator('li', {
      hasText: 'At least 1 special character (!@#$...)',
    })

    await expect(submitBtn).toBeDisabled()

    // 1. Type lowercase >= 8 chars
    await passwordInput.fill('abcdefgh')
    await expect(minLengthItem).toHaveClass(/text-emerald-700/)
    await expect(uppercaseItem).toHaveClass(/text-gray-500/)
    await expect(submitBtn).toBeDisabled()

    // 2. Add uppercase
    await passwordInput.fill('Abcdefgh')
    await expect(uppercaseItem).toHaveClass(/text-emerald-700/)
    await expect(numberItem).toHaveClass(/text-gray-500/)
    await expect(submitBtn).toBeDisabled()

    // 3. Add number
    await passwordInput.fill('Abcdefg1')
    await expect(numberItem).toHaveClass(/text-emerald-700/)
    await expect(specialItem).toHaveClass(/text-gray-500/)
    await expect(submitBtn).toBeDisabled()

    // 4. Add special character & matching confirm password
    await passwordInput.fill('Abcdefg1!')
    await expect(specialItem).toHaveClass(/text-emerald-700/)
    await expect(submitBtn).toBeDisabled()

    await confirmInput.fill('Abcdefg1!')
    await expect(submitBtn).toBeEnabled()
  })

  test('vendor settings logo upload rejects >500KB and non-image files, accepts <500KB PNG, and updates navbar', async ({
    page,
  }) => {
    const { vendorEmail, vendorPassword } = getTestCredentials()
    await loginViaUI(page, vendorEmail, vendorPassword)

    const settingsLink = page.getByRole('link', { name: 'Settings' })
    await expect(settingsLink).toBeVisible()
    await settingsLink.click()
    await expect(page).toHaveURL(/\/settings/)

    const fileInput = page.getByLabel(/Upload logo|Change logo/i)

    // Reject > 500 KB PNG
    await fileInput.setInputFiles(fixtures.oversizedLogo)
    await expect(
      page.getByText(/Logo must be 500KB or smaller/i)
    ).toBeVisible()

    // Reject non-image (.txt)
    await fileInput.setInputFiles(fixtures.invalidTxt)
    await expect(
      page.getByText(/Please select a valid image file/i)
    ).toBeVisible()

    // Accept valid < 500 KB PNG
    await fileInput.setInputFiles(fixtures.validLogo)
    await page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(
      page.getByText('Business profile saved successfully.')
    ).toBeVisible({ timeout: 20_000 })

    // Verify navbar displays uploaded logo image
    const navbarLogo = page.locator('header img')
    await expect(navbarLogo.first()).toBeVisible()
    await expect(navbarLogo.first()).toHaveAttribute('src', /logos/)
  })

  test('two isolated contexts (admin + vendor) show role-specific nav and realtime green online indicator', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const vendorContext = await browser.newContext()
    const adminContext = await browser.newContext()

    const vendorPage = await vendorContext.newPage()
    const adminPage = await adminContext.newPage()

    try {
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      await loginViaUI(adminPage, adminEmail, adminPassword)

      // Vendor should NOT see Admin link, Admin SHOULD see Admin link
      await expect(
        vendorPage.getByRole('link', { name: 'Admin', exact: true })
      ).toHaveCount(0)
      await expect(
        adminPage.getByRole('link', { name: 'Admin', exact: true })
      ).toBeVisible()

      // Both navbars show logo/initials and live green online indicator dot
      await expect(
        vendorPage.locator('header [title="Online (Realtime)"]')
      ).toBeVisible({ timeout: 15_000 })
      await expect(
        vendorPage.locator('header [title="Online (Realtime)"]')
      ).toHaveClass(/bg-emerald-500/)

      await expect(
        adminPage.locator('header [title="Online (Realtime)"]')
      ).toBeVisible({ timeout: 15_000 })
      await expect(
        adminPage.locator('header [title="Online (Realtime)"]')
      ).toHaveClass(/bg-emerald-500/)
    } finally {
      await vendorContext.close()
      await adminContext.close()
    }
  })
})
