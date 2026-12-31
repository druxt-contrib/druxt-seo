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
      ? data.trim()
      : nodeType === ELEMENT && !UNSEEN.includes(localName)
  )

const childrenOf = (node) =>
  partsOf(node).map((part) =>
    part.nodeType === TEXT ? part.data.replace(/\s+/g, ' ') : elementOf(part)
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
                ? only.trim()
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
  while (node && isPlain(node)) {
    const [part, ...more] = partsOf(node)
    if (!part) return undefined
    if (more.length || part.nodeType === TEXT) break
    node = part
  }
  return node ? elementOf(node) : undefined
}

module.exports = { cardElements }
