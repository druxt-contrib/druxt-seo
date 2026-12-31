const { DruxtClient } = require('druxt')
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
  const { title, name, path, drupal_internal__nid: nid } = attributes
  const fields = text
    .map((field) => attributes[field])
    .filter((field) => valuesOf(field).length)
  const html = fields.map(htmlOf).join('\n')
  return {
    path: (path || {}).alias || (nid && `/node/${nid}`),
    type,
    label,
    title: title || name,
    description: describe(fields[0], html),
    html,
    lines: [],
  }
}

/**
 * The content a site lists, read from Drupal as a visitor sees it: the client
 * is a new one, without the site's own headers, so nothing that is only for
 * some people can reach a public file.
 *
 * @param {object} options - Options.
 * @param {string} options.baseUrl - Drupal's address.
 * @param {string} [options.endpoint] - The path of its JSON:API.
 * @param {object} [options.prefixes] - Druxt's URL prefix for each language.
 * @param {string[]} [options.languages] - The languages to read.
 * @param {object[]} options.content - The site's `druxt.seo.content`.
 * @param {number} [options.timeout] - Milliseconds to wait for each answer.
 * @returns {Promise<object[]>} Documents, in the order of the options and then
 *   Drupal's own.
 */
const readContent = async ({
  baseUrl,
  endpoint,
  prefixes,
  languages = [],
  content,
  timeout = 30000,
}) => {
  const druxt = new DruxtClient(baseUrl, {
    ...(endpoint ? { endpoint } : {}),
    ...(prefixes ? { prefixes } : {}),
    axios: { timeout },
  })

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

  const documents = []
  for (const langcode of languages.length ? languages : [undefined]) {
    const prefix = langcode && druxt.urlPrefix(langcode)
    for (const entry of content) {
      for (const { data, included = [] } of await read(entry, langcode)) {
        for (const resource of data) {
          const { status, langcode: own } = resource.attributes
          // Drupal answers with the original where there is no translation.
          const translated =
            !langcode || !own || own === langcode || NO_LANGUAGE.includes(own)
          if (status === false || !translated) continue

          const document = {
            ...documentOf(resource, entry),
            langcode: langcode || own,
          }
          if (entry.document) {
            const extra = entry.document(resource, included, document)
            if (!extra) continue
            Object.assign(document, extra)
          }
          if (!document.path) {
            console.warn(
              `[@druxt-contrib/seo] ${entry.type} "${document.title}" has no path in Drupal, so it is left out.`
            )
            continue
          }
          if (prefix) document.path = `/${prefix}${document.path}`
          documents.push(document)
        }
      }
    }
  }
  return documents
}

module.exports = { readContent }
