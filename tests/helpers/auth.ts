import { expect, type Page } from '@playwright/test'

export function getTestCredentials() {
  const vendorEmail = process.env.TEST_VENDOR_EMAIL
  const vendorPassword = process.env.TEST_VENDOR_PASSWORD
  const adminEmail = process.env.TEST_ADMIN_EMAIL
  const adminPassword = process.env.TEST_ADMIN_PASSWORD

  if (!vendorEmail || !vendorPassword || !adminEmail || !adminPassword) {
    throw new Error(
      'Missing test credentials. Set TEST_VENDOR_EMAIL, TEST_VENDOR_PASSWORD, TEST_ADMIN_EMAIL, and TEST_ADMIN_PASSWORD in .env.test or CI secrets.'
    )
  }

  return {
    vendorEmail,
    vendorPassword,
    adminEmail,
    adminPassword,
  }
}

export async function loginViaUI(
  page: Page,
  email: string,
  password: string
): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 })
}

export function parseNairaText(text: string): number {
  const cleaned = text.replace(/[^0-9.-]/g, '')
  return Number.parseFloat(cleaned) || 0
}
