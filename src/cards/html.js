const { createDocument } = require('@mixmark-io/domino')

const TEXT = 3
const ELEMENT = 1
const UNSEEN = ['script', 'style', 'noscript', 'template']
const BLOCKS =
  /^(address|article|aside|blockquote|div|dl|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|ul)$/

/** A `style` attribute, as the object that Satori takes. */
const styleOf = (text) => {
  const style = {}
  // A value can have a `;` between quotes or parentheses.
  const pattern = /([\w-]+)\s*:\s*((?:"[^"]*"|'[^']*'|\([^)]*\)|[^;])+)/g
  for (const [, name, value] of (text || '').matchAll(pattern)) {
    const key = name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
    style[key] = value.trim()
  }
  return style
}

/** What there is to see in an element. */
const partsOf = ({ childNodes }) =>
  Array.from(childNodes).filter(({ nodeType, localName, data }) =>
    nodeType === TEXT
      ? data
      : nodeType === ELEMENT && !UNSEEN.includes(localName)
  )

/** Whether an element says of itself that it is laid out as a `kind`. */
const isLaidOut = (node, kind) =>
  new RegExp(`^(${kind})$`).test(
    styleOf(node.getAttribute('style')).display || ''
  ) ||
  new RegExp(`(^|\\s)(${kind})(\\s|$)`).test(node.getAttribute('class') || '')

/**
 * Leaves the spaces of a block that a browser shows: one between words, and
 * none at either end of a line.
 */
const collapse = (node, line = { space: true }) => {
  const end = (each) => {
    if (each.last) each.last.data = each.last.data.replace(/ $/, '')
    Object.assign(each, { space: true, last: undefined })
  }
  const isFlex = isLaidOut(node, 'flex')
  for (const part of partsOf(node)) {
    if (part.nodeType === TEXT) {
      if (isFlex) end(line)
      const text = part.data.replace(/[ \t\r\n\f]+/g, ' ')
      part.data = line.space ? text.replace(/^ /, '') : text
      if (part.data) {
        Object.assign(line, { space: part.data.endsWith(' '), last: part })
      }
    } else if (
      isFlex ||
      BLOCKS.test(part.localName) ||
      isLaidOut(part, 'block|flex')
    ) {
      end(line)
      const own = { space: true }
      collapse(part, own)
      end(own)
    } else {
      // A picture is a word of its own.
      if (!part.firstChild)
        Object.assign(line, { space: false, last: undefined })
      collapse(part, line)
    }
  }
  if (isFlex) end(line)
}

/** Text as Satori takes it, which drops a space at either end. */
const childrenOf = (node) =>
  partsOf(node).map((part) =>
    part.nodeType === TEXT
      ? part.data.replace(/^ | $/g, '\u00a0')
      : elementOf(part)
  )

const elementOf = (node) => {
  const attributes = Array.from(node.attributes)
    .map(({ name, value }) => [name, value])
    .filter(([name]) => !/^(data-|class$|style$)/.test(name))
  const style = styleOf(node.getAttribute('style'))
  const tw = node.getAttribute('class')
  const children = childrenOf(node)

  // Satori refuses a div with elements in it that isn't one of these.
  if (
    (children.length > 1 || (children[0] || {}).type) &&
    !/^(flex|none|contents)$/.test(style.display) &&
    !/(^|\s)(flex|hidden|contents)(\s|$)/.test(tw || '') &&
    node.namespaceURI.endsWith('xhtml')
  ) {
    const isStack = children.some(({ type }) => BLOCKS.test(type || ''))
    style.display = 'flex'
    if (isStack) style.flexDirection = style.flexDirection || 'column'
    else style.flexWrap = style.flexWrap || 'wrap'
  }
  const [only] = children
  return {
    type: node.localName,
    props: {
      ...Object.fromEntries(attributes),
      style,
      ...(tw ? { tw } : {}),
      ...(children.length
        ? {
            children:
              children.length === 1 && typeof only === 'string'
                ? only
                : children,
          }
        : {}),
    },
  }
}

/** An element that is there for Vue or Druxt, and not for its looks. */
const isPlain = (node) =>
  node.localName === 'div' &&
  !node.getAttribute('style') &&
  !node.getAttribute('class')

/**
 * The card in a page, as the elements that Satori draws.
 *
 * @param {string} html - The page.
 * @returns {object|undefined} The outer element; nothing without a card.
 */
const cardElements = (html) => {
  let node = createDocument(html).getElementById('druxt-seo-card')
  if (node) {
    const line = { space: true }
    collapse(node, line)
    if (line.last) line.last.data = line.last.data.replace(/ $/, '')
  }
  while (node && isPlain(node)) {
    const [part, ...more] = partsOf(node)
    if (!part) return undefined
    if (more.length || part.nodeType === TEXT) break
    node = part
  }
  return node ? elementOf(node) : undefined
}

module.exports = { cardElements }
