const { plainText, shortDescription, wordsFor } = require('./text')
const { absoluteUrl, pageUrl } = require('./urls')

const named = (name, content) => ({ hid: name, name, content })
const property = (name, content) => ({ hid: name, property: name, content })

/**
 * Structured data as scripts, named by type: a page adds to what the layout
 * has, and replaces data of the same type. It is JSON with its `<` written as
 * an escape, so that no text from Drupal can end the script.
 */
/** Whether a title already names the site, as a word of its own. */
const hasName = (title, name) =>
  ` ${title} `
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .includes(` ${name} `.replace(/[^\p{L}\p{N}]+/gu, ' '))

const jsonLd = (graphs) => {
  const seen = {}
  return graphs.map((graph) => {
    const type = [].concat(graph['@type'] || 'graph').join('-')
    const count = (seen[type] = (seen[type] || 0) + 1) - 1
    return {
      hid: `druxt-seo-${type}${count ? `-${count}` : ''}`,
      type: 'application/ld+json',
      innerHTML: JSON.stringify(graph).replace(/</g, '\\u003c'),
    }
  })
}

/**
 * The head of a page, for Vue Meta. Each entry has a `hid`, so a component
 * further down the page replaces the ones above it.
 *
 * @param {object} options - The module's options, from `resolveOptions`.
 * @param {object} page - What the page says of itself.
 * @param {string} page.path - Its path.
 * @param {string} [page.title] - Its title; the site's by default.
 * @param {string} [page.description] - Plain text; the site's by default.
 * @param {string} [page.image] - Its picture; the site's card by default.
 * @param {string} [page.type] - Its Open Graph type.
 * @param {string} [page.robots] - What it asks of search engines.
 * @param {object[]} [page.graphs] - Its structured data.
 * @returns {object} The head.
 */
const buildHead = (options, page) => {
  const { siteUrl, name, twitter } = options
  const { image, type = 'website', robots, graphs = [] } = page
  const url = pageUrl(siteUrl, page.path)
  const title = page.title || wordsFor(options.title, page.path)
  const shareTitle = hasName(title, name) ? title : `${title} · ${name}`
  const description =
    page.description || wordsFor(options.description, page.path)
  const picture = image || options.card
  const shareImage = picture && absoluteUrl(siteUrl, picture)
  const script = jsonLd(graphs)

  return {
    title,
    meta: [
      named('description', description),
      named('robots', robots),
      property('og:type', type),
      property('og:site_name', name),
      property('og:title', shareTitle),
      property('og:description', description),
      property('og:url', url),
      property('og:image', shareImage),
      // The size of the site's card. A page's own picture can have any size,
      // and `skip` takes away the entries of a component above it as well.
      ...(options.card
        ? [
            { ...property('og:image:width', '1200'), skip: Boolean(image) },
            { ...property('og:image:height', '630'), skip: Boolean(image) },
          ]
        : []),
      named('twitter:card', shareImage ? 'summary_large_image' : 'summary'),
      named('twitter:site', twitter),
      named('twitter:title', shareTitle),
      named('twitter:description', description),
      named('twitter:image', shareImage),
    ].filter(({ content }) => content),
    link: [{ hid: 'canonical', rel: 'canonical', href: url }],
    script,
    __dangerouslyDisableSanitizersByTagID: Object.fromEntries(
      script.map(({ hid }) => [hid, ['innerHTML']])
    ),
  }
}

/**
 * `$druxtSeo`, for the components of a site.
 *
 * @param {object} options - The module's options.
 * @param {object} context - The Nuxt context.
 * @returns {object} `head(page)`, for a component's own `head()`,
 *   `describe(html)`, for the description of one, and `text(html)`, for all
 *   the words.
 */
const createSeo = (options, { app, route }) => ({
  text: plainText,
  describe: (html) => shortDescription(plainText(html)),
  head: (page = {}) => {
    // The root instance's route is reactive, so a head in a layout follows it.
    const { path } = (app.router.app || {}).$route || route
    return buildHead(options, { path, ...page })
  },
})

module.exports = { buildHead, createSeo }
