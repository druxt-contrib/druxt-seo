const { readMetatag } = require('../lib/head')
const { plainText } = require('../lib/text')

/** Content that has no language belongs to every one. */
const NO_LANGUAGE = ['und', 'zxx']

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The values of a field, which is null, one value or a list of them. */
const valuesOf = (field) => [].concat(field || []).filter(Boolean)

/** A text field as HTML. One without a text format is plain text. */
const htmlOf = (field) =>
  valuesOf(field)
    .map((value) =>
      typeof value === 'string'
        ? `<p>${escapeHtml(value)}</p>`
        : value.processed || ''
    )
    .join('\n')

/** What the text says first: its summary, or its first paragraph. */
const describe = (field, html) => {
  const [{ summary } = {}] = valuesOf(field)
  const paragraphs = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []
  return (
    plainText(summary) ||
    paragraphs.map(plainText).find(Boolean) ||
    plainText(html)
  )
}

/** A resource as a document, from the fields that every type has. */
const documentOf = ({ type, attributes }, { label, text = ['body'] }) => {
  const { title, name, path, changed, drupal_internal__nid: nid } = attributes
  const { description, robots } = readMetatag(attributes.metatag).page
  const fields = text
    .map((field) => attributes[field])
    .filter((field) => valuesOf(field).length)
  const html = fields.map(htmlOf).join('\n')
  return {
    path: (path || {}).alias || (nid && `/node/${nid}`),
    type,
    label,
    title: title ?? name,
    description: description || describe(fields[0], html),
    html,
    lines: [],
    ...(changed ? { changed } : {}),
    ...(robots ? { robots } : {}),
  }
}

/** A document with what the site says of it, in the forms the files need. */
const withOwn = (document, own) => {
  const given = Object.entries(own).filter(([, value]) => value != null)
  const all = { ...document, ...Object.fromEntries(given) }
  return {
    ...all,
    title: String(all.title ?? ''),
    description: String(all.description),
    lines: [].concat(all.lines),
  }
}

/** The documents of a site, each with what the files need. */
const finish = (documents) =>
  documents
    .map((document) => ({
      ...document,
      title: String(document.title ?? ''),
      description: String(document.description ?? ''),
      label: String(document.label ?? 'Pages'),
      lines: [].concat(document.lines ?? []),
    }))
    .filter(({ title, path }) => {
      const problem = !title
        ? 'has no title'
        : !String(path || '').startsWith('/') && 'has no path on the site'
      if (problem) {
        console.warn(
          `[@druxt-contrib/seo] The document "${title || path}" ${problem}, so it is left out.`
        )
      }
      return !problem
    })

/**
 * What the files say of a site: the content it lists, read from Drupal as a
 * visitor sees it, with what the site makes of that, and its home pages.
 *
 * @param {object} options - Options.
 * @param {object} options.client - How to read Drupal, as in `druxt.js`.
 * @param {string} options.baseUrl - Drupal's address.
 * @param {string} [options.endpoint] - The path of its JSON:API.
 * @param {object} [options.prefixes] - Druxt's URL prefix for each language.
 * @param {string[]} [options.languages] - The languages to read.
 * @param {object[]} options.content - The site's `druxt.seo.content`.
 * @param {Function} [options.documents] - The site's `druxt.seo.documents`.
 * @param {number} [options.timeout] - Milliseconds to wait for each answer.
 * @returns {Promise<object>} The `documents`, in the order of the options and
 *   then Drupal's own, and `homes`, the path of each home page.
 */
const readSite = async ({ documents = (found) => found, ...options }) => {
  const { languages = [], content } = options
  const { found, homes } =
    languages.length || content.length
      ? await readDrupal({ ...options, languages })
      : { found: [], homes: ['/'] }
  return { homes, documents: finish(await documents(found)) }
}

const readDrupal = async ({
  client,
  baseUrl,
  endpoint,
  prefixes,
  languages,
  content,
  timeout = 30000,
}) => {
  const settings = { baseUrl, endpoint, timeout }
  let druxt = client.connect(settings)
  if (languages.length) {
    // Drupal's own prefixes, under the ones that the site sets.
    const known = await client.languages(druxt, { endpoint, prefixes })
    // Druxt guesses each one that Drupal doesn't give, even where it is away.
    if (languages.some((each) => !known.find((o) => o.langcode === each))) {
      await client.get(druxt, endpoint || '/jsonapi').catch(({ message }) => {
        throw new Error(
          `[@druxt-contrib/seo] Could not read the languages. ${message}`
        )
      })
    }
    druxt = client.connect({
      ...settings,
      prefixes: Object.fromEntries(
        known.map(({ langcode, prefix }) => [langcode, prefix])
      ),
    })
  }

  const read = async ({ type, sort, include }, langcode) => {
    const query = {
      ...(type.startsWith('node--') ? { 'filter[status]': 1 } : {}),
      ...(sort ? { sort } : {}),
      ...(include ? { include: [].concat(include).join(',') } : {}),
    }
    try {
      const pages = await druxt.getCollectionAll(type, query, langcode)
      if (!pages[0]) throw new Error('Drupal has no such type.')
      return pages
    } catch ({ message }) {
      const language = langcode ? ` in ${langcode}` : ''
      throw new Error(
        `[@druxt-contrib/seo] Could not read ${type}${language}. ${message}`
      )
    }
  }

  /** The UUID of the node at the front page, where it is one. */
  const readHome = async (prefix) => {
    const url = `${prefix ? `/${prefix}` : ''}/router/translate-path?path=/`
    try {
      return ((await client.get(druxt, url)).entity || {}).uuid
    } catch ({ message, response }) {
      // A site with no front page of its own, or none for a visitor.
      if (response && response.status < 500) return undefined
      throw new Error(
        `[@druxt-contrib/seo] Could not read the home page. ${message}`
      )
    }
  }

  const documents = []
  for (const langcode of languages.length ? languages : [undefined]) {
    const prefix = langcode && druxt.urlPrefix(langcode)
    const home = await readHome(prefix)
    for (const entry of content) {
      for (const { data, included = [] } of await read(entry, langcode)) {
        for (const resource of data) {
          const { status, langcode: own } = resource.attributes
          // Drupal answers with the original where there is no translation.
          const translated =
            !langcode || !own || own === langcode || NO_LANGUAGE.includes(own)
          if (status === false || !translated) continue

          const found = {
            ...documentOf(resource, entry),
            langcode: langcode || own,
            // Druxt sends a visitor on from the front page's own path.
            ...(home && resource.id === home ? { path: '/' } : {}),
          }
          const extra = entry.document
            ? entry.document(resource, included, found)
            : {}
          if (!extra) continue
          const document = withOwn(found, extra)
          if (!document.title) {
            console.warn(
              `[@druxt-contrib/seo] ${entry.type} ${resource.id} has no title, so it is left out. A site can give it one with \`document\`.`
            )
            continue
          }
          if (!document.path) {
            console.warn(
              `[@druxt-contrib/seo] ${entry.type} "${document.title}" has no path in Drupal, so it is left out.`
            )
            continue
          }
          if (prefix) {
            document.path = `/${prefix}${document.path}`.replace(/\/$/, '')
          }
          documents.push(document)
        }
      }
    }
  }
  const homes = languages.length
    ? languages.map((langcode) => `/${druxt.urlPrefix(langcode)}`)
    : ['/']
  return { found: documents, homes }
}

module.exports = { readSite }
