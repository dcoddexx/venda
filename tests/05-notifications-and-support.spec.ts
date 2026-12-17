import { expect, test } from '@playwright/test'
import { getTestCredentials, loginViaUI } from './helpers/auth'

test.describe('Batch 2: Real-Time Notifications, Notices & Support Tickets', () => {
  test('notification bell is mobile-safe at 390x844 with zero horizontal overflow', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword } = getTestCredentials()
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    const page = await ctx.newPage()

    try {
      await loginViaUI(page, vendorEmail, vendorPassword)
      await page.getByTestId('notification-bell-btn').click()
      await expect(page.getByTestId('notification-panel')).toBeVisible()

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

  test('admin sends targeted notification, vendor receives it in Realtime, reads and clears unread state', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const adminCtx = await browser.newContext()
    const vendorCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    const vendorPage = await vendorCtx.newPage()

    const uniqueTitle = `CI Alert ${Date.now()}`
    const uniqueBody = 'Please verify your latest payout details.'

    try {
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      await loginViaUI(adminPage, adminEmail, adminPassword)

      await adminPage.goto('/admin')
      await adminPage.getByRole('button', { name: 'Notifications' }).click()

      await adminPage.getByLabel('Target Audience').selectOption('single')
      await adminPage.getByLabel('Filter target vendor').fill(vendorEmail)

      const vendorSelect = adminPage.getByLabel('Select vendor')
      const matchingOption = await vendorSelect
        .locator('option', { hasText: vendorEmail })
        .first()
        .getAttribute('value')
      expect(matchingOption).toBeTruthy()
      await vendorSelect.selectOption(matchingOption!)

      await adminPage.getByLabel('Title *').fill(uniqueTitle)
      await adminPage.getByLabel('Message *').fill(uniqueBody)
      await adminPage.getByLabel('Action URL (Optional)').fill('/settings')
      await adminPage.getByRole('button', { name: 'Send Notification' }).click()

      await expect(
        adminPage.getByText(/Notification delivered to 1 recipient/i)
      ).toBeVisible({ timeout: 15_000 })

      // Vendor sees unread badge in Realtime
      await expect(
        vendorPage.getByTestId('notification-unread-badge')
      ).toBeVisible({ timeout: 15_000 })

      await vendorPage.getByTestId('notification-bell-btn').click()
      const panel = vendorPage.getByTestId('notification-panel')
      await expect(panel).toBeVisible()

      const notifRow = panel.locator('button', { hasText: uniqueTitle }).first()
      await expect(notifRow).toBeVisible()
      await expect(notifRow).toHaveClass(/border-indigo-600/)

      // Click opens reader overlay and marks read
      await notifRow.click()
      await expect(panel.getByText(uniqueBody)).toBeVisible()
      await panel.getByRole('button', { name: 'Back to Notifications' }).click()

      const readRow = panel.locator('button', { hasText: uniqueTitle }).first()
      await expect(readRow).toHaveClass(/bg-white/)
    } finally {
      await adminCtx.close()
      await vendorCtx.close()
    }
  })

  test('admin publishes a pinned notice visible on /dashboard and cleans it up in finally', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const adminCtx = await browser.newContext()
    const vendorCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    const vendorPage = await vendorCtx.newPage()

    const noticeTitle = `CI Notice ${Date.now()}`
    let created = false

    try {
      await loginViaUI(adminPage, adminEmail, adminPassword)
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)

      await adminPage.goto('/admin')
      await adminPage.getByRole('button', { name: 'Notices' }).click()
      await adminPage.getByLabel('Banner Title *').fill(noticeTitle)
      await adminPage.getByLabel('Severity').selectOption('info')
      await adminPage
        .getByLabel('Message *')
        .fill('Automated CI notice verification.')
      await adminPage.getByRole('button', { name: 'Publish Notice' }).click()

      await expect(adminPage.getByText(noticeTitle)).toBeVisible({
        timeout: 15_000,
      })
      created = true

      await vendorPage.reload()
      await expect(vendorPage.getByText(noticeTitle)).toBeVisible({
        timeout: 15_000,
      })
    } finally {
      if (created) {
        try {
          await adminPage.goto('/admin')
          await adminPage.getByRole('button', { name: 'Notices' }).click()
          await adminPage
            .getByRole('button', { name: `Delete notice ${noticeTitle}` })
            .click()
        } catch (err) {
          console.error('Failed to clean up test notice:', err)
        }
      }
      await adminCtx.close()
      await vendorCtx.close()
    }
  })

  test('vendor submits a support ticket, admin replies, and vendor receives support_reply notification', async ({
    browser,
  }) => {
    const { vendorEmail, vendorPassword, adminEmail, adminPassword } =
      getTestCredentials()

    const adminCtx = await browser.newContext()
    const vendorCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    const vendorPage = await vendorCtx.newPage()

    const ticketSubject = `CI Support ${Date.now()}`
    const adminReply = 'We have checked your account and resolved the issue.'

    try {
      await loginViaUI(vendorPage, vendorEmail, vendorPassword)
      await loginViaUI(adminPage, adminEmail, adminPassword)

      // Vendor creates support ticket
      await vendorPage.goto('/support')
      await vendorPage.getByRole('button', { name: 'New Support Ticket' }).click()
      await vendorPage.getByLabel('Subject *').fill(ticketSubject)
      await vendorPage.getByLabel('Message *').fill('Testing support ticket thread.')
      await vendorPage.getByRole('button', { name: 'Submit Ticket' }).click()

      await expect(
        vendorPage.getByRole('heading', { name: ticketSubject })
      ).toBeVisible({ timeout: 15_000 })

      // Admin opens Support Inbox and replies
      await adminPage.goto('/admin')
      await adminPage.getByRole('button', { name: 'Support Inbox' }).click()
      await adminPage.locator('button', { hasText: ticketSubject }).first().click()

      await adminPage.getByLabel('Admin reply message').fill(adminReply)
      await adminPage.getByRole('button', { name: 'Reply' }).click()
      await expect(adminPage.getByText(adminReply)).toBeVisible({
        timeout: 15_000,
      })

      // Vendor receives support_reply notification
      await vendorPage.getByTestId('notification-bell-btn').click()
      await expect(
        vendorPage.getByTestId('notification-panel').getByText(ticketSubject)
      ).toBeVisible({ timeout: 15_000 })
    } finally {
      await adminCtx.close()
      await vendorCtx.close()
    }
  })
})
