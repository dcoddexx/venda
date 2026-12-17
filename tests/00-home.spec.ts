import { expect, test } from '@playwright/test'

test.describe('Home Page, Motion Reel & Route Robots Protection', () => {
  test('home page renders cleanly on desktop and 390x844 mobile without horizontal overflow, and interactive reel works', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    await expect(
      page.getByRole('heading', { name: /Turn every DM into a paid order/i })
    ).toBeVisible()

    const desktopNoOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
    expect(desktopNoOverflow).toBe(true)

    // Interactive product reel scene buttons
    await page.getByRole('button', { name: '2. Share' }).click()
    await expect(page.getByText('WHATSAPP & IG DM')).toBeVisible()

    await page.getByRole('button', { name: '3. Pay & Upload' }).click()
    await expect(page.getByText('MOBILE CHECKOUT')).toBeVisible()

    await page.getByRole('button', { name: '4. Confirmed' }).click()
    await expect(page.getByText('Status: Paid')).toBeVisible()

    // Mobile viewport overflow check (390x844)
    await page.setViewportSize({ width: 390, height: 844 })
    const mobileNoOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
    expect(mobileNoOverflow).toBe(true)
  })

  test('RouteRobotsManager sets index,follow on / and noindex,nofollow on /login and /i/:shortCode', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'index, follow'
    )

    await page.goto('/login')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow'
    )

    await page.goto('/i/TEST123')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow'
    )
  })

  test('home page does not intercept protected route redirects to /login', async ({
    page,
  }) => {
    for (const protectedPath of ['/dashboard', '/settings', '/admin']) {
      await page.goto(protectedPath)
      await expect(page).toHaveURL(/\/login/)
    }
  })
})
