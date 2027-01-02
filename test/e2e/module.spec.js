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
    // As Metatag has it by default, with the name of the Drupal site.
    await expect(page).toHaveTitle('Quiet tea | druxt-seo')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/quiet-tea'
    )
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Quiet tea | druxt-seo'
    )
    // From the site's wrapper component for a post.
    for (const name of ['name="description"', 'property="og:description"']) {
      const tag = page.locator(`meta[${name}]`)
      await expect(tag).toHaveCount(1)
      await expect(tag).toHaveAttribute('content', 'Quiet tea in a line.')
    }
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      'content',
      'article'
    )
    const data = page.locator('script[type="application/ld+json"]')
    expect(JSON.parse(await data.textContent())).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Quiet tea',
    })
  })

  test('has the address of the page a visitor goes on to', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Green tea' }).first().click()
    await expect(page).toHaveTitle('Green tea | druxt-seo')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/green-tea'
    )
  })

  test("has an editor's own words from Metatag", async ({ page }) => {
    // The server never sees what comes after the `#`.
    await page.goto('/tagged-tea?from=mail#how')
    await page.waitForFunction(() => window.$nuxt && window.$nuxt.$el)
    await expect(page).toHaveTitle("The editor's tea")
    const content = async (name) => {
      const tag = page.locator(`meta[${name}]`)
      await expect(tag).toHaveCount(1)
      return tag.getAttribute('content')
    }
    expect(await content('name="description"')).toBe('What the editor says.')
    expect(await content('property="og:title"')).toBe('Tea to share')
    expect(await content('property="og:description"')).toBe(
      'What the editor says.'
    )
    expect(await content('name="keywords"')).toBe('tea, cups')
    // What Metatag leaves out is the component's, and the module's.
    expect(await content('property="og:type"')).toBe('article')
    expect(await content('property="og:image"')).toContain('/og/tagged-tea.png')
    const canonical = page.locator('link[rel="canonical"]')
    await expect(canonical).toHaveCount(1)
    await expect(canonical).toHaveAttribute(
      'href',
      'http://localhost:3000/tagged-tea'
    )
  })

  test('keeps a post out of search for an editor', async ({
    page,
    request,
  }) => {
    await page.goto('/shy-tea')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex'
    )
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(0)
    for (const name of ['/sitemap.xml', '/llms.txt', '/llms-full.txt']) {
      expect(await (await request.get(name)).text()).not.toContain('shy-tea')
    }
  })

  test('has files for search engines and assistants', async ({ request }) => {
    const read = async (name) => (await request.get(name)).text()

    const sitemap = await read('/sitemap.xml')
    for (const path of ['', 'green-tea', 'quiet-tea']) {
      expect(sitemap).toContain(`<loc>http://localhost:3000/${path}</loc>`)
    }
    expect(await read('/robots.txt')).toContain('/sitemap.xml')
    expect(await read('/llms.txt')).toContain(
      '- [Quiet tea](http://localhost:3000/quiet-tea): Quiet tea in a line.'
    )
    const text = await read('/llms-full.txt')
    expect(text).toContain('See [green tea](http://localhost:3000/green-tea).')
    for (const file of [sitemap, await read('/llms.txt'), text]) {
      expect(file.toLowerCase()).not.toContain('secret')
    }
  })

  test('has a share card for each page', async ({ page, request }) => {
    const addresses = []
    for (const path of ['/', '/quiet-tea']) {
      await page.goto(path)
      const tag = page.locator('meta[property="og:image"]')
      await expect(tag).toHaveCount(1)
      addresses.push(await tag.getAttribute('content'))
    }
    expect(addresses[1]).toMatch(
      /^http:\/\/localhost:3000\/og\/quiet-tea\.png\?v=/
    )
    for (const address of addresses) {
      const { pathname, search } = new URL(address)
      const response = await request.get(pathname + search)
      expect(response.headers()['content-type']).toBe('image/png')
      const picture = await response.body()
      expect(picture.readUInt32BE(16)).toBe(1200)
      expect(picture.readUInt32BE(20)).toBe(630)
    }

    // The example's wrapper fills the card of a post with the accent color,
    // where the module's own design has the background.
    const [home, post] = await page.evaluate(
      (sources) =>
        Promise.all(
          sources.map(async (source) => {
            const picture = new Image()
            picture.src = source
            await picture.decode()
            const canvas = document.createElement('canvas')
            canvas.width = canvas.height = 1
            const context = canvas.getContext('2d')
            context.drawImage(picture, -1150, -315)
            return [...context.getImageData(0, 0, 1, 1).data].join()
          })
        ),
      addresses.map((address) => address.replace(/^https?:\/\/[^/]+/, ''))
    )
    expect(post).not.toBe(home)
  })

  test('keeps the page that cards are drawn from to itself', async ({
    page,
  }) => {
    await page.goto('/_druxt-seo/card/1')
    await expect(page.locator('#druxt-seo-card')).toHaveCount(0)
  })

  test('matches the committed baseline @visual', async ({ page }) => {
    await page.goto('/')
    // Fonts and images settle after load; without this the first render is
    // captured mid-layout and every run differs from every other.
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveScreenshot('home.png', { fullPage: true })
  })
})
