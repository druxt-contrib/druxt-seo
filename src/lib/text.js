const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  times: '×',
  frac12: '½',
  euro: '€',
  pound: '£',
  szlig: 'ß',
}

/** The marks on a letter, such as the one in `&eacute;`. */
const MARKS = {
  grave: '\u0300',
  acute: '\u0301',
  circ: '\u0302',
  tilde: '\u0303',
  uml: '\u0308',
  ring: '\u030a',
  cedil: '\u0327',
}

/** An entry of a list, and not something that every object has. */
const own = (list, key) =>
  Object.prototype.hasOwnProperty.call(list, key) ? list[key] : undefined

/** A named entity. A browser gets this too, so it has no list of them all. */
const entity = (name) => {
  const [, letter, mark] = name.match(/^([a-z])([a-z]+)$/i) || []
  return own(MARKS, mark)
    ? (letter + MARKS[mark]).normalize('NFC')
    : own(NAMED, name.toLowerCase())
}

/** One pass over the entities, so that text about markup is not read as markup. */
const decode = (text) =>
  text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|([a-z]+\d*));/gi,
    (all, hex, dec, name) => {
      if (name) return entity(name) || all
      const code = hex ? parseInt(hex, 16) : Number(dec)
      return code <= 0x10ffff ? String.fromCodePoint(code) : all
    }
  )

/**
 * The words of some HTML, on one line.
 *
 * @param {string} html - HTML from Drupal.
 * @returns {string} Its text.
 */
const plainText = (html) =>
  decode(
    String(html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      // A value between quotes can have a `>` in it.
      .replace(/<(?:"[^"]*"|'[^']*'|[^<>"'])+>/g, ' ')
      .replace(/<[^<>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Text cut to a whole word, for a description. Google shows about 160
 * characters of one.
 *
 * @param {string} text - Text without markup.
 * @param {number} [limit] - The most characters to keep.
 * @returns {string} The text, with an ellipsis where it was cut.
 */
const shortDescription = (text, limit = 160) => {
  if (text.length <= limit) return text
  // Not in the middle of a character that takes two places, such as an emoji.
  const cut = text.slice(0, limit).replace(/[\ud800-\udbff]$/, '')
  const space = cut.lastIndexOf(' ')
  const words = space > 0 ? cut.slice(0, space) : cut
  return `${words.replace(/[\s,;:.]+$/, '')}…`
}

/**
 * The site's words for a page: a string, or one for each language that the
 * page's path can start with. The first is for any other path.
 *
 * @param {string|object} words - A string, or strings by language.
 * @param {string} [path] - The path of the page.
 * @returns {string} The words.
 */
const wordsFor = (words, path = '') =>
  typeof words === 'string'
    ? words
    : words[path.split('/')[1]] || Object.values(words)[0]

/**
 * The section of a site that a path is in: the first one listed that fits. A
 * `*` in a section's path stands for any one part of it.
 *
 * @param {object[]} sections - The site's sections.
 * @param {string} path - The path of a page.
 * @returns {object} The section, empty for a path outside them all.
 */
const sectionOf = (sections, path) => {
  const parts = String(path || '')
    .split('/')
    .filter(Boolean)
  return (
    sections.find((section) =>
      section.path
        .split('/')
        .filter(Boolean)
        .every((part, index) =>
          part === '*' ? parts[index] : part === parts[index]
        )
    ) || {}
  )
}

module.exports = {
  plainText,
  sectionOf,
  shortDescription,
  wordsFor,
}
