const TurndownService = require('turndown')
const { absoluteUrl, linkUrl } = require('../lib/urls')

/** What a link in a text file can be: something to open, or to write to. */
const PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:']

/** The full address of a link, or nothing where the file is no use to it. */
const addressOf = (href, siteUrl) => {
  try {
    const { protocol } = new URL(href, siteUrl)
    if (href.trim().startsWith('#') || !PROTOCOLS.includes(protocol)) return ''
    return linkUrl(new URL(absoluteUrl(siteUrl, href.trim())).href)
  } catch {
    return ''
  }
}

/**
 * Text as Markdown shows it, with the characters that mean something escaped.
 *
 * @param {string} text - Plain text.
 * @returns {string} Markdown.
 */
const escapeText = (text) =>
  TurndownService.prototype
    .escape(text)
    .replace(/</g, '\\<')
    // One inside a word, as in `max_age`, means nothing.
    .replace(/(?<=[\p{L}\p{N}])\\_(?=[\p{L}\p{N}])/gu, '_')

/** One line of plain text, such as a title, that may have `code` in it. */
const escapeLine = (text) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(`[^`]+`)/)
    .map((part, index) => (index % 2 ? part : escapeText(part)))
    .join('')

/**
 * Drupal's HTML as Markdown, with full addresses, since the file is read away
 * from the site. Pictures are left out.
 *
 * @param {string} html - HTML from a text field.
 * @param {object} options - Options.
 * @param {string} options.siteUrl - The site's own address.
 * @param {number} [options.headingOffset] - Levels to put headings down by.
 * @returns {string} Markdown.
 */
const toMarkdown = (html, { siteUrl, headingOffset = 0 }) => {
  const service = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
  })
  service.escape = escapeText
  service.remove(['script', 'style'])
  service.addRule('image', { filter: 'img', replacement: () => '' })
  service.addRule('heading', {
    filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
    replacement: (content, { nodeName }) => {
      const level = Math.min(Number(nodeName[1]) + headingOffset, 6)
      return `\n\n${'#'.repeat(level)} ${content.replace(/\s*\n\s*/g, ' ')}\n\n`
    },
  })
  service.addRule('link', {
    filter: 'a',
    replacement: (content, node) => {
      const url = addressOf(node.getAttribute('href') || '#', siteUrl)
      return url && content.trim() ? `[${content}](${url})` : content
    },
  })
  // Turndown puts three spaces after a marker, and an item's text under them.
  service.addRule('listItem', {
    filter: 'li',
    replacement: (content, node) => {
      const list = node.parentNode
      const items = Array.from(list.children)
      const start = Number(list.getAttribute('start') || 1)
      const marker =
        list.nodeName === 'OL' ? `${start + items.indexOf(node)}. ` : '- '
      const text = content
        .trim()
        .replace(/\n(?=[^\n])/g, `\n${' '.repeat(marker.length)}`)
      return marker + text + (node.nextSibling ? '\n' : '')
    },
  })
  return service
    .turndown(html || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .trim()
}

/** Links of a line outside its code, with full addresses. */
const fullLinks = (line, siteUrl) =>
  line
    .split(/(`+[^`]*`+)/)
    .map((part, index) =>
      index % 2
        ? part
        : part
            .replace(/(\]\(<?)(?=\/(?!\/))/g, (all) => all + siteUrl)
            .replace(/^(\s*\[[^\]]+\]:\s*)(?=\/(?!\/))/, (all) => all + siteUrl)
    )
    .join('')

/**
 * Markdown that a site already has, to go in a file of many pages: with full
 * addresses, its headings further down, and no code left open at the end. Code
 * is kept as it was typed.
 *
 * @param {string} text - Markdown.
 * @param {object} options - Options.
 * @param {string} options.siteUrl - The site's own address.
 * @param {number} options.headingOffset - Levels to put headings down by.
 * @returns {string} Markdown.
 */
const siteMarkdown = (text, { siteUrl, headingOffset }) => {
  let open = ''
  // An indent makes code after an empty line, except in a list.
  let isList = false
  let canIndent = true
  const lines = text
    // Empty lines, and not the indent of the first one with text.
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd()
    .split(/\r?\n/)
    .map((line) => {
      const [, fence, rest] = line.match(/^\s*(`{3,}|~{3,})(.*)$/) || []
      if (open) {
        const closes = fence && fence.startsWith(open) && !rest.trim()
        if (closes) open = ''
        return line
      }
      const isIndented = /^(?: {4}| {0,3}\t)/.test(line)
      if (isIndented && line.trim() && canIndent && !isList) return line
      // A line such as ```x``` is code on one line, and opens nothing.
      if (fence && !(fence[0] === '`' && rest.includes('`'))) {
        open = fence
        return line
      }
      if (!line.trim()) {
        canIndent = true
        return line
      }
      if (/^ {0,3}(?:[-*+]|\d+[.)])\s/.test(line)) isList = true
      else if (canIndent && /^\S/.test(line)) isList = false
      canIndent = false
      return fullLinks(line, siteUrl).replace(
        /^( {0,3})(#{1,6})(?=\s)/,
        (all, indent, marks) =>
          indent + '#'.repeat(Math.min(marks.length + headingOffset, 6))
      )
    })
  return [...lines, ...(open ? [open] : [])].join('\n')
}

module.exports = { escapeLine, siteMarkdown, toMarkdown }
