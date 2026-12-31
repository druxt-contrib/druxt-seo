const { existsSync, promises: fs } = require('fs')
const { join } = require('path')
const { pageUrl } = require('../lib/urls')
const { readContent } = require('./content')
const { buildLlms, buildLlmsFull } = require('./llms')
const { buildRobots, buildSitemap, isListed } = require('./sitemap')

/**
 * Adds a page for each document to `nuxt generate`, and writes the files that
 * search engines and assistants read beside them.
 *
 * @param {object} nuxt - The Nuxt instance.
 * @param {object} site - The site's Nuxt options.
 * @param {object} options - The module's options.
 */
module.exports = (nuxt, site, options) => {
  const { baseUrl, endpoint, prefixes } = site.druxt
  const { siteUrl, languages, content } = options
  let documents
  let rendered
  let listed

  nuxt.hook('generate:before', () => {
    documents = []
    rendered = new Map()
    listed = []
  })

  // An error here stops the build. Files with half of the content would go
  // live without anyone knowing.
  nuxt.hook('generate:extendRoutes', async (routes) => {
    if (!content.length) return
    documents = await readContent({
      baseUrl,
      endpoint,
      prefixes,
      languages,
      content,
    })
    const known = new Set(routes.map(({ route }) => pageUrl(siteUrl, route)))
    for (const { path } of documents) {
      const url = pageUrl(siteUrl, path)
      if (!known.has(url)) routes.push({ route: path, payload: null })
      known.add(url)
    }
  })

  // A page has its HTML in the first of these, and is on the disk by the
  // second. Another module can still leave it out in between.
  nuxt.hook('generate:page', (page) => {
    rendered.set(page.route, page)
  })
  nuxt.hook('generate:routeCreated', ({ route }) => {
    if (isListed(rendered.get(route), options)) listed.push(route)
    rendered.delete(route)
  })

  nuxt.hook('generate:done', async () => {
    const files = {
      'robots.txt': buildRobots(options),
      'sitemap.xml': buildSitemap(options, listed),
      ...(content.length
        ? {
            'llms.txt': buildLlms(options, documents),
            'llms-full.txt': buildLlmsFull(options, documents),
          }
        : {}),
    }
    const written = []
    for (const [name, text] of Object.entries(files)) {
      if (existsSync(join(site.srcDir, site.dir.static, name))) {
        console.warn(
          `[@druxt-contrib/seo] ${site.dir.static}/${name} is the site's own, so it is kept.`
        )
        continue
      }
      await fs.writeFile(join(site.generate.dir, name), text)
      written.push(name)
    }
    console.info(
      `[@druxt-contrib/seo] Wrote ${written.join(', ')}: ${listed.length} pages, ${documents.length} with their text.`
    )
  })
}
