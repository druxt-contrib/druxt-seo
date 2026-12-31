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
  TurndownService.prototype.escape(text).replace(/</g, '\\<')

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
      return `\n\n${'#'.repeat(level)} ${content}\n\n`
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

module.exports = { escapeText, toMarkdown }
