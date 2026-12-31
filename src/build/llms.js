const { absoluteUrl, linkUrl, pageUrl } = require('../lib/urls')
const { wordsFor } = require('../lib/text')
const { escapeText, toMarkdown } = require('./markdown')

const languageName = (langcode) =>
  new Intl.DisplayNames(['en'], { type: 'language' }).of(langcode)

const item = (title, url, description) =>
  `- [${escapeText(title)}](${linkUrl(url)})` +
  (description ? `: ${escapeText(description)}` : '')

/** Items of a list by what `key` says of each, in the order they come. */
const grouped = (items, key) => {
  const groups = new Map()
  for (const each of items) {
    groups.set(key(each), [...(groups.get(key(each)) || []), each])
  }
  return groups
}

/** Facts, one on each line however they were typed. */
const factList = (lines) =>
  lines
    .map((line) =>
      String(line ?? '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .map((line) => `- ${escapeText(line)}`)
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
        item(each.title, pageUrl(siteUrl, each.path), each.description)
      )
      .join('\n')
  const [first] = languages
  const main = documents.filter(({ langcode }) => !first || langcode === first)
  const others = documents.filter((document) => !main.includes(document))

  const blocks = [`# ${escapeText(name)}`]
  const summary = wordsFor(description)
  if (summary) blocks.push(`> ${escapeText(summary)}`)
  blocks.push(llms.intro)
  for (const [label, items] of grouped(main, (document) => document.label)) {
    blocks.push(`## ${escapeText(label)}`, list(items))
  }
  if (llms.links.length) {
    blocks.push(
      '## Links',
      llms.links
        .map((link) =>
          item(link.title, absoluteUrl(siteUrl, link.url), link.description)
        )
        .join('\n')
    )
  }
  blocks.push(
    '## Optional',
    item(
      'Full text',
      `${siteUrl}/llms-full.txt`,
      'Every page above, as one Markdown file.'
    )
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
const buildLlmsFull = ({ siteUrl, name, description }, documents) => {
  const blocks = [`# ${escapeText(name)}: full text`]
  const summary = wordsFor(description)
  if (summary) blocks.push(`> ${escapeText(summary)}`)
  blocks.push(
    `Each page starts after a horizontal rule, with its title and its address. Cite that address and not this file. The index is at ${siteUrl}/llms.txt.`
  )
  for (const document of documents) {
    blocks.push(
      '---',
      `## ${escapeText(document.title)}`,
      `Source: ${pageUrl(siteUrl, document.path)}`,
      factList(document.lines),
      // Its headings go under the page's title.
      toMarkdown(document.html, { siteUrl, headingOffset: 2 }) ||
        escapeText(document.description)
    )
  }
  return file(blocks)
}

module.exports = { buildLlms, buildLlmsFull }
