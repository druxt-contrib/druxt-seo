const { createDocument } = require('@mixmark-io/domino')
const { isHidden } = require('../lib/head')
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
  return Array.from(createDocument(head).getElementsByTagName(name)).map(
    ({ attributes }) =>
      Object.fromEntries(
        Array.from(attributes).map(({ name: key, value }) => [key, value])
      )
  )
}

const isExcluded = (path, pattern) => {
  // `test` starts where it last stopped, for a pattern with a `g`.
  if (typeof pattern !== 'string') return path.search(pattern) !== -1
  // In one spelling, since a path can be encoded or not.
  const own = pageUrl('', path)
  const left = pageUrl('', pattern)
  // Every path is below the home page, which can be left out alone.
  return own === left || (left !== '/' && own.startsWith(`${left}/`))
}

/** Whether the site's options leave a page's `path` in the files. */
const isOpen =
  ({ sitemap }) =>
  ({ path, robots }) =>
    !isHidden(robots) &&
    !sitemap.exclude.some((pattern) => isExcluded(path, pattern))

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
const isListed = ({ route, html, errors = [] }, options) => {
  const { siteUrl } = options
  if (errors.length || !isOpen(options)({ path: route })) return false

  const robots = headTags(html, 'meta').filter(
    ({ name = '' }) => name.toLowerCase() === 'robots'
  )
  if (robots.some(({ content }) => isHidden(content))) return false

  const canonical = headTags(html, 'link').find(
    ({ rel = '' }) => rel.toLowerCase() === 'canonical'
  )
  const { href = '' } = canonical || {}
  // A site can spell its own canonical links in another way.
  return (
    href.startsWith(siteUrl) &&
    pageUrl(siteUrl, href.slice(siteUrl.length)) === pageUrl(siteUrl, route)
  )
}

/**
 * The pages of a site that runs on a server, where there is no list of what
 * was generated: its home pages, its content and what it lists itself.
 *
 * @param {object} options - The module's options.
 * @param {object} site - What was read of the site.
 * @param {string[]} site.homes - The path of each home page.
 * @param {object[]} site.documents - Its content.
 * @returns {object[]} Pages, each with a `path` and maybe `changed`.
 */
const listPages = (options, { homes, documents }) => {
  // A home page can have a document too, which says whether to list it.
  const hidden = new Set(
    documents
      .filter(({ sitemap, robots }) => sitemap === false || isHidden(robots))
      .map(({ path }) => pageUrl('', path))
  )
  return [
    ...[...homes.map((path) => ({ path })), ...documents].filter(
      ({ path }) => !hidden.has(pageUrl('', path))
    ),
    ...options.sitemap.paths.map((path) => ({ path })),
  ].filter(isOpen(options))
}

/** The day of a date, in UTC. A wrong one is worse than none. */
const lastmod = (changed) => {
  const date = new Date(changed)
  return changed && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, 10)
    : ''
}

/** Each address of some pages once, with the day it changed. */
const listUrls = ({ siteUrl }, pages) => {
  const urls = new Map()
  for (const { path, changed } of pages) {
    const url = pageUrl(siteUrl, path)
    urls.set(url, urls.get(url) || lastmod(changed))
  }
  return [...urls]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([loc, day]) => ({ loc, ...(day ? { lastmod: day } : {}) }))
}

/**
 * `sitemap.xml`. A page has a date only where its content does: a build writes
 * every page again, so the day of a file says nothing.
 *
 * @param {object} options - The module's options.
 * @param {object[]} pages - The pages, each with a `path` and maybe `changed`.
 * @returns {string} The file.
 */
const buildSitemap = (options, pages) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...listUrls(options, pages).map(
      ({ loc, lastmod: day }) =>
        `  <url><loc>${escapeXml(loc)}</loc>` +
        `${day ? `<lastmod>${day}</lastmod>` : ''}</url>`
    ),
    '</urlset>',
    '',
  ].join('\n')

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

module.exports = {
  buildRobots,
  buildSitemap,
  headTags,
  isListed,
  isOpen,
  listPages,
}
