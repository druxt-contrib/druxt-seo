const { pageUrl } = require('../lib/urls')

const escapeXml = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

/** The attributes of each tag of a name in a page's head. */
const headTags = (html, name) => {
  const [head] = html.split(/<\/head>/i)
  const tags = head.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || []
  return tags.map((tag) => {
    const attributes = {}
    const pattern = /([\w:-]+)=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
    for (const [, key, double, single, bare] of tag.matchAll(pattern)) {
      attributes[key.toLowerCase()] = double || single || bare || ''
    }
    return attributes
  })
}

const isExcluded = (path, pattern) =>
  typeof pattern === 'string'
    ? path === pattern ||
      // Every path is below the home page, which can be left out alone.
      (pattern !== '/' && path.startsWith(`${pattern.replace(/\/$/, '')}/`))
    : pattern.test(path)

/**
 * Whether a page that was generated belongs in the sitemap: one that worked,
 * that can be in search, and that gives its own address as the canonical one.
 *
 * @param {object} page - The page, from Nuxt's `generate:page` hook.
 * @param {string} page.route - Its route.
 * @param {string} page.html - Its HTML.
 * @param {object[]} [page.errors] - What went wrong with it.
 * @param {object} options - The module's options.
 * @returns {boolean} Whether to list it.
 */
const isListed = ({ route, html, errors = [] }, { siteUrl, sitemap }) => {
  if (errors.length) return false
  if (sitemap.exclude.some((pattern) => isExcluded(route, pattern)))
    return false

  const robots = headTags(html, 'meta').filter(
    ({ name = '' }) => name.toLowerCase() === 'robots'
  )
  if (robots.some(({ content = '' }) => /\b(noindex|none)\b/i.test(content))) {
    return false
  }

  const canonical = headTags(html, 'link').find(
    ({ rel = '' }) => rel.toLowerCase() === 'canonical'
  )
  const { href = '' } = canonical || {}
  const address = href.replace(/&amp;/g, '&')
  // A site can spell its own canonical links in another way.
  return (
    address.startsWith(siteUrl) &&
    pageUrl(siteUrl, address.slice(siteUrl.length)) === pageUrl(siteUrl, route)
  )
}

/**
 * `sitemap.xml`. It has no `lastmod`: a build writes every page again, so it
 * has no true date to give.
 *
 * @param {object} options - The module's options.
 * @param {string[]} routes - The routes to list.
 * @returns {string} The file.
 */
const buildSitemap = ({ siteUrl }, routes) => {
  const urls = new Set(routes.map((route) => pageUrl(siteUrl, route)))
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...urls]
      .sort()
      .map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
}

/**
 * `robots.txt`. The site's scripts and styles stay open, since a search engine
 * needs them to see a page as a visitor does.
 *
 * @param {object} options - The module's options.
 * @returns {string} The file.
 */
const buildRobots = ({ siteUrl, robots }) =>
  [
    'User-agent: *',
    'Allow: /',
    ...robots.disallow.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n')

module.exports = { buildRobots, buildSitemap, isListed }
