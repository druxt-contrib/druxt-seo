const { DrupalJsonApiParams } = require('drupal-jsonapi-params')
const { plainText, sectionOf, shortDescription, wordsFor } = require('./text')
const { absoluteUrl, cardUrl, pageUrl, trimSlashes } = require('./urls')

/** What a share card measures. */
const CARD = { width: 1200, height: 630 }

const named = (name, content) => ({ hid: name, name, content })
const property = (name, content) => ({ hid: name, property: name, content })

/** Whether a title already names the site, as a word of its own. */
const hasName = (title, name) =>
  ` ${title} `
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .includes(` ${name} `.replace(/[^\p{L}\p{N}]+/gu, ' '))

/** The title on a share card, which has no browser window to name the site. */
const shareTitleOf = ({ name, shareTitle }, page, title) => {
  if (page.shareTitle) return page.shareTitle
  if (hasName(title, name)) return title
  return (shareTitle || `%s · ${name}`).replace('%s', () => title)
}

/** Whether a page asks to stay out of search. */
const isHidden = (robots) => /\b(noindex|none)\b/i.test(robots || '')

/**
 * Structured data as scripts, named by type: a page adds to what the layout
 * has, and replaces data of the same type. It is JSON with its `<` written as
 * an escape, so that no text from Drupal can end the script.
 */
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

/** A page's picture with its details, or nothing without an address. */
const pictureOf = (image) => {
  const picture = typeof image === 'string' ? { url: image } : image || {}
  return picture.url ? picture : undefined
}

/** The entries of an object that say something. */
const filled = (object) =>
  Object.fromEntries(Object.entries(object || {}).filter(([, value]) => value))

/** The attributes that a tag from Metatag can have on a page. */
const META = ['name', 'property', 'http-equiv', 'itemprop']
const LINK = ['rel', 'href', 'hreflang', 'type', 'sizes', 'media', 'color']

/** The links that the page itself can have, and not its styles. */
const LINKS =
  /^(alternate|author|(shortcut |apple-touch-|mask-)?icon|apple-touch-icon-precomposed|license|manifest|next|prev|publisher|shortlink)$/i

/** Metatag's tags that have a place in the module's head, by what is there. */
const SHARED = {
  'og:title': 'title',
  'twitter:title': 'title',
  'og:description': 'description',
  'twitter:description': 'description',
  'og:site_name': '',
  'twitter:card': '',
  'twitter:site': '',
}
const PICTURE = ['og:image', 'og:image:url', 'og:image:secure_url']
const TAKEN = [
  ...Object.keys(SHARED),
  ...PICTURE,
  'title',
  'description',
  'robots',
  'og:type',
  'og:url',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'twitter:image',
  'twitter:image:alt',
]

/** A way to read an address of Drupal: as its own, and as the site's. */
const addressesOf = (siteUrl, drupal) => {
  const bases = drupal.filter(Boolean).map(trimSlashes)
  const full = (url) => {
    try {
      return new URL(url, `${bases[0]}/`).href
    } catch {
      // Whatever an editor typed, or a tag that is read without an address.
      return url
    }
  }
  return {
    full,
    toSite: (url) => {
      const own = full(url)
      const base = bases.find((each) => `${own}/`.startsWith(`${each}/`))
      if (!base) return own
      const [path] = own.slice(base.length).split(/[?#]/)
      return pageUrl(siteUrl, path) + own.slice(base.length + path.length)
    },
  }
}

/**
 * What Drupal's Metatag module says of a page, from the `metatag` field that it
 * adds to an entity in JSON:API.
 *
 * @param {object[]} tags - The field, a list of tags with their attributes.
 * @param {object} [site] - Where the page is.
 * @param {string} [site.siteUrl] - The site's own address.
 * @param {string[]} [site.drupal] - The addresses of Drupal, its public one
 *   first.
 * @param {boolean} [site.isHome] - Whether the page is the front page, whose
 *   address Drupal gives as another one.
 * @returns {object} The `page`, as `buildHead` takes one, the `words` of the
 *   share tags that Metatag has by themselves, and its other `tags`.
 */
const readMetatag = (tags, { siteUrl = '', drupal = [], isHome } = {}) => {
  const { full, toSite } = addressesOf(siteUrl, drupal)
  const words = {}
  const others = []
  const counts = {}
  let canonical

  /** Metatag can have a tag more than once, such as one for each topic. */
  const add = (tag, key, attributes) => {
    const count = (counts[key] = (counts[key] || 0) + 1)
    others.push({ tag, hid: count > 1 ? `${key}-${count}` : key, attributes })
  }

  for (const { tag, attributes } of [].concat(tags || []).filter(Boolean)) {
    // Schema.org Metatag sends its parts as tags, which aren't for a page.
    if (!attributes || attributes.schema_metatag) continue
    if (tag === 'meta') {
      const kind = META.find((each) => attributes[each])
      const content = String(attributes.content ?? '')
      if (!kind || !content) continue
      const key = String(attributes[kind])
      if (!TAKEN.includes(key)) add('meta', key, { [kind]: key, content })
      else if (!words[key]) words[key] = content
    }
    if (tag === 'link' && attributes.href) {
      const rel = String(attributes.rel || '')
      const href = String(attributes.href)
      if (rel === 'canonical') canonical = isHome ? undefined : toSite(href)
      if (!LINKS.test(rel)) continue
      const known = LINK.filter((each) => attributes[each])
      // A page in another language is on the site. An icon is in Drupal.
      const isPage = attributes.hreflang || /^(next|prev|shortlink)$/i.test(rel)
      add('link', [rel, attributes.hreflang].filter(Boolean).join('-'), {
        ...Object.fromEntries(
          known.map((each) => [each, `${attributes[each]}`])
        ),
        href: isPage ? toSite(href) : full(href),
      })
    }
  }

  const picture = PICTURE.map((name) => words[name]).find(Boolean)
  const url = picture || words['twitter:image']
  return {
    page: filled({
      title: words.title,
      description: words.description,
      robots: words.robots,
      type: words['og:type'],
      canonical,
      image: url && {
        url: full(url),
        width: words['og:image:width'],
        height: words['og:image:height'],
        alt: words['og:image:alt'] || words['twitter:image:alt'],
      },
    }),
    words,
    tags: others,
  }
}

/**
 * The head of a page, for Vue Meta. Each entry has a `hid`, so a component
 * further down the page replaces the ones above it.
 *
 * @param {object} options - The module's options, from `resolveOptions`.
 * @param {object} page - What the page says of itself.
 * @param {string} page.path - Its path.
 * @param {string} [page.title] - Its title; the site's by default.
 * @param {string} [page.shareTitle] - Its title on a share card.
 * @param {string} [page.description] - Plain text; its section's or the
 *   site's by default.
 * @param {string|object} [page.image] - Its picture, or the `url`, `width`,
 *   `height` and `alt` of one; a card by default.
 * @param {string[]} [page.card] - What the site's design draws on the page's
 *   card, beyond the title and description.
 * @param {string} [page.type] - Its Open Graph type.
 * @param {string} [page.robots] - What it asks of search engines.
 * @param {object[]} [page.graphs] - Its structured data.
 * @param {object} [page.fallback] - Any of these, for where neither the page
 *   nor Metatag says more.
 * @param {object} [metatag] - What Metatag says of it, from `readMetatag`.
 * @returns {object} The head.
 */
const buildHead = (options, given, metatag = {}) => {
  const { siteUrl, name, twitter } = options
  const { words = {}, tags = [], page: drupal = {} } = metatag
  const own = filled({ ...given, image: pictureOf(given.image) })
  const page = { ...filled(given.fallback), ...drupal, ...own }
  const { type = 'website', robots, graphs = [] } = page
  const url = (!own.path && page.canonical) || pageUrl(siteUrl, page.path)
  const title = page.title || wordsFor(options.title, page.path)
  // A title from Metatag is a whole one, with the name of the site in it.
  const isWhole = Boolean(drupal.title) && !own.title
  /** A share tag of Metatag's, unless the page's component says its own. */
  const word = (key) => (own[SHARED[key]] ? undefined : words[key])
  const shareTitle =
    own.shareTitle ||
    word('og:title') ||
    (isWhole ? title : shareTitleOf(options, page, title))
  const section = sectionOf(options.sections || [], page.path)
  const description =
    page.description ||
    wordsFor(section.description || '', page.path) ||
    wordsFor(options.description, page.path)
  const shareDescription = word('og:description') || description

  const image = pictureOf(page.image)
  const drawn = Boolean(options.cards) && !isHidden(robots)
  const site = drawn
    ? cardUrl(siteUrl, page.path, [
        options.cards,
        shareTitle,
        shareDescription,
        section.label || '',
        ...(page.card || []),
      ])
    : options.card
  const picture = image ? image.url : site
  const shareImage = picture && absoluteUrl(siteUrl, picture)
  const { width, height, alt } = image || CARD
  const shareTwitter =
    (image && !pictureOf(own.image) && words['twitter:image']) || shareImage
  const hasSize = Boolean(width && height)

  const script = jsonLd(graphs)
  const tagsOf = (kind) =>
    tags
      .filter(({ tag }) => tag === kind)
      .map(({ hid, attributes }) => ({ hid, ...attributes }))

  return {
    title,
    // A layout would add the name again.
    ...(isWhole ? { titleTemplate: '%s' } : {}),
    meta: [
      named('description', description),
      named('robots', robots),
      property('og:type', type),
      property('og:site_name', word('og:site_name') || name),
      property('og:title', shareTitle),
      property('og:description', shareDescription),
      property('og:url', url),
      property('og:image', shareImage),
      // What is known of the picture. `skip` takes away the entries of a
      // component above this one as well.
      ...(picture
        ? [
            { ...property('og:image:width', `${width}`), skip: !hasSize },
            { ...property('og:image:height', `${height}`), skip: !hasSize },
            { ...property('og:image:alt', `${alt}`), skip: !alt },
            { ...named('twitter:image:alt', `${alt}`), skip: !alt },
          ]
        : []),
      named(
        'twitter:card',
        word('twitter:card') || (shareImage ? 'summary_large_image' : 'summary')
      ),
      named('twitter:site', word('twitter:site') || twitter),
      named('twitter:title', word('twitter:title') || shareTitle),
      named(
        'twitter:description',
        word('twitter:description') || shareDescription
      ),
      named('twitter:image', shareTwitter),
      ...tagsOf('meta'),
    ].filter(({ content }) => content),
    link: [
      { hid: 'canonical', rel: 'canonical', href: url },
      ...tagsOf('link'),
    ],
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
const createSeo = (options, context) => ({
  text: plainText,
  describe: (html) => shortDescription(plainText(html)),
  head: (page = {}) => {
    const { app, route } = context
    // The root instance's route is reactive, so a head in a layout follows it.
    const current = (app.router.app || {}).$route || route
    return buildHead(
      options,
      // Metatag can say another path than the route's, as the page can.
      { ...page, fallback: { path: current.path, ...page.fallback } },
      metatagOf(options, context, current)
    )
  },
})

/** The tags of the entity at a route, from what Druxt's store has of it. */
const metatagOf = ({ siteUrl }, { $druxt, store }, { path, meta = {} }) => {
  const { druxt, druxtRouter } = (store || {}).state || {}
  // A generated page can be opened at an address with more in it than the one
  // it was made for, such as a mark for its visits.
  const { routes = {} } = druxtRouter || {}
  const spelled = pageUrl('', path)
  const key = Object.keys(routes).find(
    (each) => pageUrl('', each.split(/[?#]/)[0]) === spelled
  )
  const found = routes[key]
  const { type, uuid, langcode = meta.langcode } = (found || {}).props || {}
  const copies = (((druxt || {}).resources || {})[type] || {})[uuid] || {}
  const { attributes } = (copies[langcode] || {}).data || {}
  const tags = (attributes || {}).metatag
  if (!tags) return undefined

  // Drupal writes the address that it is known by, and a server can read it
  // at another one. Each can have a folder.
  const { baseUrl = '' } = ($druxt || {}).options || {}
  const [, host = ''] =
    String(found.canonical || '').match(/^(https?:\/\/[^/]+)/i) || []
  const [, folder = ''] = baseUrl.match(/^https?:\/\/[^/]+(.*)$/i) || []
  return readMetatag(tags, {
    siteUrl,
    drupal: [host && host + folder, baseUrl],
    isHome: found.isHomePath,
  })
}

/**
 * Has Druxt ask for Metatag's tags with the page's entity, where a component
 * asks for only some of its fields. They come anyway where it asks for all.
 *
 * @param {object} store - The Vuex store.
 */
const askForMetatag = (store) => {
  const { state } = store
  // Without Metatag in Drupal, Druxt would ask again each time.
  const without = new Set()

  /** What the store has of the entity of the current page, if it is that. */
  const attributesOf = ({ type, id, prefix }) => {
    const copies = ((state.druxt.resources || {})[type] || {})[id] || {}
    return ((copies[prefix] || {}).data || {}).attributes || {}
  }
  const isPage = ({ type, id }) => {
    const { props } = (state.druxtRouter || {}).route || {}
    return Boolean(props) && props.type === type && props.uuid === id
  }

  store.subscribeAction({
    before: ({ type: name, payload }) => {
      if (name !== 'druxt/getResource' || !isPage(payload)) return
      const { type, query } = payload
      if (without.has(type) || !(query || {}).getQueryObject) return
      const fields = (query.getQueryObject().fields || {})[type]
      if (!fields || fields.split(',').includes('metatag')) return
      payload.query = new DrupalJsonApiParams()
        .initialize(query)
        .addFields(type, [...fields.split(','), 'metatag'])
    },
    after: ({ type: name, payload }) => {
      if (name !== 'druxt/getResource' || !isPage(payload)) return
      const attributes = attributesOf(payload)
      if (Object.keys(attributes).length && !('metatag' in attributes)) {
        without.add(payload.type)
      }
    },
  })
}

module.exports = {
  askForMetatag,
  buildHead,
  createSeo,
  isHidden,
  readMetatag,
  shareTitleOf,
}
