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

  test('gives a post its own title, address and share tags', async ({
    page,
  }) => {
    await page.goto('/quiet-tea')
    await expect(page).toHaveTitle('Quiet tea')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/quiet-tea'
    )
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Quiet tea · Druxt SEO'
    )
  })

  test('has the address of the page a visitor goes on to', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Green tea' }).first().click()
    await expect(page).toHaveTitle('Green tea')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/green-tea'
    )
  })

  test('has files for search engines and assistants', async ({ request }) => {
    // The dev server has none: they are written with the generated site.
    test.skip(!process.env.PLAYWRIGHT_BASE_URL)
    const read = async (name) => (await request.get(name)).text()

    const sitemap = await read('/sitemap.xml')
    for (const path of ['', 'green-tea', 'quiet-tea']) {
      expect(sitemap).toContain(`<loc>http://localhost:3000/${path}</loc>`)
    }
    expect(await read('/robots.txt')).toContain('/sitemap.xml')
    expect(await read('/llms.txt')).toContain(
      '- [Quiet tea](http://localhost:3000/quiet-tea): All about Quiet tea.'
    )
    const text = await read('/llms-full.txt')
    expect(text).toContain('See [green tea](http://localhost:3000/green-tea).')
    for (const file of [sitemap, await read('/llms.txt'), text]) {
      expect(file.toLowerCase()).not.toContain('secret')
    }
  })

  test('matches the committed baseline @visual', async ({ page }) => {
    await page.goto('/')
    // Fonts and images settle after load; without this the first render is
    // captured mid-layout and every run differs from every other.
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveScreenshot('home.png', { fullPage: true })
  })
})
