const { trimSlashes } = require('./lib/urls')

const fail = (option, problem) => {
  throw new Error(`[@druxt-contrib/seo] ${option} ${problem}`)
}

/** The marks for a link, as the text after its `?`. */
const queryText = (query = '') =>
  typeof query === 'string'
    ? query.replace(/^\?/, '')
    : new URLSearchParams(query).toString()

/**
 * Checks a site's options and fills in the ones it leaves out.
 *
 * @param {object} [seo] - `druxt.seo` from the Nuxt config.
 * @returns {object} Every option, with a value.
 */
const resolveOptions = (seo = {}) => {
  const siteUrl = trimSlashes(String(seo.siteUrl || ''))
  if (!/^https?:\/\/[^/]/i.test(siteUrl)) {
    fail(
      'druxt.seo.siteUrl',
      "must be the site's full address, such as https://example.com"
    )
  }
  if (!seo.name) fail('druxt.seo.name', 'must be the name of the site')

  const { content = [], sections = [], documents, shareTitle = '' } = seo
  for (const { type, label } of content) {
    if (!type || !label) {
      fail('druxt.seo.content', 'needs a type and a label in each entry')
    }
  }
  for (const { path } of sections) {
    if (!path) fail('druxt.seo.sections', 'needs a path in each entry')
  }
  if (documents && typeof documents !== 'function') {
    fail('druxt.seo.documents', 'must be a function')
  }
  if (shareTitle && !shareTitle.includes('%s')) {
    fail('druxt.seo.shareTitle', 'needs a %s, where the title goes')
  }

  const llms = seo.llms || {}
  return {
    siteUrl,
    name: seo.name,
    title: seo.title || seo.name,
    description: seo.description || '',
    shareTitle,
    card: seo.card || '',
    cards: seo.cards ? { ...(seo.cards === true ? {} : seo.cards) } : null,
    twitter: seo.twitter || '',
    sections,
    languages: seo.languages || [],
    content,
    documents: documents || null,
    llms: {
      intro: '',
      links: [],
      ...llms,
      query: queryText(llms.query),
      fullQuery: queryText(llms.fullQuery),
    },
    sitemap: { exclude: [], paths: [], ...seo.sitemap },
    robots: { disallow: [], ...seo.robots },
    maxAge: seo.maxAge ?? 300,
  }
}

module.exports = { resolveOptions }
