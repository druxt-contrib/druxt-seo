const { test, expect } = require('@playwright/test')

/**
 * The unit tests build a head and swap a route. These check that both reach
 * the pages of a real Nuxt application on a real Drupal.
 */

test.describe('the example application', () => {
  test('gives the home page the title and address of the site', async ({
    page,
  }) => {
    const response = await page.goto('/')
    expect(response.status()).toBe(200)
    await expect(page).toHaveTitle('Druxt SEO example')
    const canonical = page.locator('link[rel="canonical"]')
    await expect(canonical).toHaveCount(1)
    await expect(canonical).toHaveAttribute(
      'href',
      /^http:\/\/localhost:3000\/$/
    )
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Druxt SEO example'
    )
  })

  test('matches the committed baseline @visual', async ({ page }) => {
    await page.goto('/')
    // Fonts and images settle after load; without this the first render is
    // captured mid-layout and every run differs from every other.
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveScreenshot('home.png', { fullPage: true })
  })
})
