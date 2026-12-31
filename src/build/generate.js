const { existsSync, promises: fs } = require('fs')
const { dirname, join, relative } = require('path')
const { pageUrl } = require('../lib/urls')
const { cardOf, documentOf } = require('./cards')
const { buildLlms, buildLlmsFull } = require('./llms')
const { buildRobots, buildSitemap, isListed } = require('./sitemap')

/**
 * Adds a page for each document to `nuxt generate`, and writes the files that
 * search engines and assistants read beside them.
 *
 * @param {object} nuxt - The Nuxt instance.
 * @param {object} site - The site's Nuxt options.
 * @param {object} options - The module's options.
 * @param {object} files - Reads the site and draws cards, from `createFiles`.
 */
module.exports = (nuxt, site, options, files) => {
  const { siteUrl } = options
  const hasText = Boolean(options.content.length || options.documents)
  let documents
  let rendered
  let listed
  let cards

  nuxt.hook('generate:before', () => {
    documents = []
    rendered = new Map()
    listed = []
    cards = new Map()
  })

  // An error here stops the build. Files with half of the content would go
  // live without anyone knowing.
  nuxt.hook('generate:extendRoutes', async (routes) => {
    if (!hasText) return
    documents = (await files.read()).documents
    const known = new Set(routes.map(({ route }) => pageUrl(siteUrl, route)))
    for (const { path } of documents) {
      const url = pageUrl(siteUrl, path)
      // Nuxt has looked at its own list before this one.
      const isLeftOut = (site.generate.exclude || []).some((pattern) =>
        typeof pattern === 'string'
          ? pattern === path
          : path.search(pattern) !== -1
      )
      // Encoded, since Nuxt decodes it.
      if (!known.has(url) && !isLeftOut) {
        routes.push({ route: pageUrl('', path), payload: null })
      }
      known.add(url)
    }
  })

  // A page has its HTML in the first of these, and is on the disk by the
  // second. Another module can still leave it out in between.
  nuxt.hook('generate:page', (page) => {
    rendered.set(page.route, page)
  })
  nuxt.hook('generate:routeCreated', ({ route }) => {
    const page = rendered.get(route)
    if (isListed(page, options)) listed.push(route)
    const card = options.cards && cardOf(page.html, options)
    if (card) cards.set(card.address, card)
    rendered.delete(route)
  })

  /** A picture for each page that names one. */
  const drawCards = async () => {
    const folder = join(site.generate.dir, 'og')
    let count = 0
    for (const card of cards.values()) {
      // A host decodes the address of a file before it looks for it.
      const name = decodeURIComponent(card.address.split('?')[0])
      const file = join(site.generate.dir, name)
      if (relative(folder, file).startsWith('..')) {
        console.warn(
          `[@druxt-contrib/seo] No card for ${card.path}, which has no place among the others.`
        )
        continue
      }
      // The site's own, from its `static/` folder.
      if (existsSync(file)) continue
      const document = documentOf(documents, card.path)
      await fs.mkdir(dirname(file), { recursive: true })
      await fs.writeFile(file, await files.draw({ ...card, document }))
      count++
    }
    return count
  }

  nuxt.hook('generate:done', async () => {
    // Nothing is listed at an address that has no page.
    const found = documents
    const pages = new Set(listed.map((route) => pageUrl(siteUrl, route)))
    const isPage = ({ path }) => pages.has(pageUrl(siteUrl, path))
    const missing = documents.filter((document) => !isPage(document))
    documents = documents.filter(isPage)
    if (missing.length) {
      console.warn(
        `[@druxt-contrib/seo] Left out of llms.txt, since the sitemap doesn't list their pages: ${missing
          .map(({ path }) => path)
          .join(', ')}`
      )
    }
    const hidden = new Set(
      found
        .filter(({ sitemap }) => sitemap === false)
        .map(({ path }) => pageUrl(siteUrl, path))
    )
    const listing = listed
      .filter((route) => !hidden.has(pageUrl(siteUrl, route)))
      .map((path) => ({ path }))
    const texts = {
      'robots.txt': buildRobots(options),
      'sitemap.xml': buildSitemap(options, [
        ...listing,
        // Listed already, and here for the day each one changed.
        ...documents.filter(({ sitemap }) => sitemap !== false),
      ]),
      ...(hasText
        ? {
            'llms.txt': buildLlms(options, documents),
            'llms-full.txt': buildLlmsFull(options, documents),
          }
        : {}),
    }
    const written = []
    for (const [name, text] of Object.entries(texts)) {
      if (existsSync(join(site.srcDir, site.dir.static, name))) {
        console.warn(
          `[@druxt-contrib/seo] ${site.dir.static}/${name} is the site's own, so it is kept.`
        )
        continue
      }
      await fs.writeFile(join(site.generate.dir, name), text)
      written.push(name)
    }
    const drawn = await drawCards()
    files.close()
    console.info(
      `[@druxt-contrib/seo] Wrote ${written.join(', ')}: ${listing.length} pages, ${documents.length} with their text` +
        `${options.cards ? `, and ${drawn} share cards` : ''}.`
    )
  })
}
