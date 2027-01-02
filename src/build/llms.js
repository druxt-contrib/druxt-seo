const { absoluteUrl, linkUrl, pageUrl } = require('../lib/urls')
const { wordsFor } = require('../lib/text')
const { escapeLine, siteMarkdown, toMarkdown } = require('./markdown')

const languageName = (langcode) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(langcode)
  } catch {
    // Drupal lets a site make up its own.
    return langcode
  }
}

const item = (title, url, description) =>
  `- [${escapeLine(title)}](${linkUrl(url)})` +
  (description ? `: ${escapeLine(description)}` : '')

/** An address with the site's mark for its visits. */
const marked = (url, query) => {
  if (!query) return url
  const [address, ...anchor] = url.split('#')
  const joined = `${address}${address.includes('?') ? '&' : '?'}${query}`
  return [joined, ...anchor].join('#')
}
const markedUrl = (siteUrl, path, query) =>
  marked(pageUrl(siteUrl, path), query)

/** A date as a day, where it is one. */
const day = (date) => {
  // `toJSON` gives nothing for a date that isn't one.
  const text = date instanceof Date ? date.toJSON() : date
  const [found = ''] = String(text || '').match(/^\d{4}-\d\d-\d\d/) || []
  return found
}

/** Items of a list by what `key` says of each, in the order they come. */
const grouped = (items, key) => {
  const groups = new Map()
  for (const each of items) {
    const name = key(each)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(each)
  }
  return groups
}

/** Facts, one on each line however they were typed. */
const factList = (lines) =>
  lines
    .map((line) => escapeLine(String(line ?? '')))
    .filter(Boolean)
    .map((line) => `- ${line}`)
    .join('\n')

const file = (blocks) => `${blocks.filter(Boolean).join('\n\n')}\n`

/**
 * `llms.txt`, the index of a site for assistants: https://llmstxt.org. What is
 * under `## Optional` is what the format lets a reader skip.
 *
 * @param {object} options - The module's options.
 * @param {object[]} documents - The site's content, from `readContent`.
 * @returns {string} The file.
 */
const buildLlms = (
  { siteUrl, name, description, languages, llms },
  documents
) => {
  const list = (items) =>
    items
      .map((each) =>
        item(
          each.title,
          markedUrl(siteUrl, each.path, llms.query),
          each.description
        )
      )
      .join('\n')
  const linkList = (links) =>
    links
      .map((link) =>
        item(
          link.title,
          marked(
            absoluteUrl(siteUrl, link.url),
            // Another site's analytics are its own.
            /^\/(?!\/)/.test(link.url) && llms.query
          ),
          link.description
        )
      )
      .join('\n')
  const listed = documents.filter(
    ({ llms: files = true }) => files === true || files === 'index'
  )
  const [first] = languages
  const isMain = ({ langcode }) => !first || !langcode || langcode === first
  const main = listed.filter((each) => isMain(each) && !each.optional)
  const optional = listed.filter((each) => isMain(each) && each.optional)
  const others = listed.filter((each) => !isMain(each))
  const links = llms.links.filter((link) => !link.optional)

  const blocks = [`# ${escapeLine(name)}`]
  const summary = wordsFor(description)
  if (summary) blocks.push(`> ${escapeLine(summary)}`)
  blocks.push(llms.intro)
  for (const [label, items] of grouped(main, (document) => document.label)) {
    blocks.push(`## ${escapeLine(label)}`, list(items))
  }
  if (links.length) blocks.push('## Links', linkList(links))
  blocks.push(
    '## Optional',
    [
      item(
        'Full text',
        `${siteUrl}/llms-full.txt`,
        'Every page above, as one Markdown file.'
      ),
      list(optional),
      linkList(llms.links.filter((link) => link.optional)),
    ]
      .filter(Boolean)
      .join('\n')
  )
  for (const [langcode, items] of grouped(
    others,
    (document) => document.langcode
  )) {
    blocks.push(`In ${languageName(langcode)}:`, list(items))
  }
  return file(blocks)
}

/**
 * `llms-full.txt`, the text itself, for an assistant to read in one request.
 *
 * @param {object} options - The module's options.
 * @param {object[]} documents - The site's content, from `readContent`.
 * @returns {string} The file.
 */
const buildLlmsFull = (
  { siteUrl, name, description, llms: { fullQuery } },
  documents
) => {
  const blocks = [`# ${escapeLine(name)}: full text`]
  const summary = wordsFor(description)
  if (summary) blocks.push(`> ${escapeLine(summary)}`)
  blocks.push(
    `Each page starts after a horizontal rule, with its title and its address. Cite that address and not this file. The index is at ${siteUrl}/llms.txt.`
  )
  const written = documents.filter(
    ({ llms: files = true }) => files === true || files === 'full'
  )
  for (const document of written) {
    // Its headings go under the page's title.
    const options = { siteUrl, headingOffset: 2 }
    const published = day(document.published)
    blocks.push(
      '---',
      `## ${escapeLine(document.title)}`,
      `Source: ${markedUrl(siteUrl, document.path, fullQuery)}` +
        (published ? `\nPublished: ${published}` : ''),
      factList(document.lines || []),
      (document.markdown
        ? siteMarkdown(document.markdown, options)
        : toMarkdown(document.html, options)) ||
        escapeLine(document.description || '')
    )
  }
  return file(blocks)
}

module.exports = { buildLlms, buildLlmsFull }
