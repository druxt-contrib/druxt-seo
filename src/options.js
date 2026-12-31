const fail = (option, problem) => {
  throw new Error(`[@druxt-contrib/seo] ${option} ${problem}`)
}

/**
 * Checks a site's options and fills in the ones it leaves out.
 *
 * @param {object} [seo] - `druxt.seo` from the Nuxt config.
 * @returns {object} Every option, with a value.
 */
const resolveOptions = (seo = {}) => {
  const siteUrl = String(seo.siteUrl || '').replace(/\/+$/, '')
  if (!/^https?:\/\/[^/]/i.test(siteUrl)) {
    fail(
      'druxt.seo.siteUrl',
      "must be the site's full address, such as https://example.com"
    )
  }
  if (!seo.name) fail('druxt.seo.name', 'must be the name of the site')

  const content = seo.content || []
  for (const { type, label } of content) {
    if (!type || !label) {
      fail('druxt.seo.content', 'needs a type and a label in each entry')
    }
  }

  return {
    siteUrl,
    name: seo.name,
    title: seo.title || seo.name,
    description: seo.description || '',
    card: seo.card || '',
    twitter: seo.twitter || '',
    languages: seo.languages || [],
    content,
    llms: { intro: '', links: [], ...seo.llms },
    sitemap: { exclude: [], ...seo.sitemap },
    robots: { disallow: [], ...seo.robots },
  }
}

module.exports = { resolveOptions }
