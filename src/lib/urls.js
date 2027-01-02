/** One spelling of part of a path, from either an encoded or a plain one. */
const encodePart = (part) => {
  try {
    return encodeURIComponent(decodeURIComponent(part))
  } catch {
    // A bare `%`, so it was never encoded.
    return encodeURIComponent(part)
  }
}

/** Drupal's own spelling, which has `&` and `+` encoded as well. */
const encode = (path) => path.split('/').map(encodePart).join('/')

/**
 * An address without the slashes at its end. A pattern such as `/\/+$/` looks
 * again from each slash, which is slow for an address of many.
 *
 * @param {string} url - The address or path.
 * @returns {string} The address.
 */
const trimSlashes = (url) => {
  let end = url.length
  while (url[end - 1] === '/') end--
  return url.slice(0, end)
}

/**
 * The address of a page on the site, one for each page: without a trailing
 * slash, except for the home page.
 *
 * @param {string} siteUrl - The site's own address, with any folder it is in.
 * @param {string} path - The page's path.
 * @returns {string} The page's full address.
 */
const pageUrl = (siteUrl, path) =>
  siteUrl + (trimSlashes(encode(String(path || ''))) || '/')

/**
 * The full address of a file. One that names a host keeps it.
 *
 * @param {string} siteUrl - The site's own address.
 * @param {string} url - The file's address or path.
 * @returns {string} The full address.
 */
const absoluteUrl = (siteUrl, url) => {
  if (/^[a-z][a-z\d+.-]*:/i.test(url)) return url
  if (url.startsWith('//')) return `https:${url}`
  return siteUrl + (url.startsWith('/') ? url : `/${url}`)
}

/**
 * An address for a Markdown link, which a parenthesis or a space would end.
 *
 * @param {string} url - A full address.
 * @returns {string} The same address, safe between `(` and `)`.
 */
const linkUrl = (url) =>
  url.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29')

/**
 * A short mark of some text (FNV-1a), the same on the server and in a browser.
 *
 * @param {string} text - Any text.
 * @returns {string} The mark.
 */
const fingerprint = (text) => {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/** Where the drawn cards are, under the site's address. */
const CARDS = '/og'

/**
 * The address of the card that is drawn for a page. A service that shows a
 * shared link keeps its picture by address, so `facts` go in as a mark: a card
 * that changes has a new one.
 *
 * @param {string} siteUrl - The site's own address.
 * @param {string} path - The page's path.
 * @param {string[]} facts - What the card shows.
 * @returns {string} The card's full address.
 */
const cardUrl = (siteUrl, path, facts) => {
  const page = pageUrl('', path)
  const mark = fingerprint(facts.join('\n'))
  // The home page has `index`, so a page of that name has something after it.
  const name =
    page === '/' ? '/index' : page.replace(/^\/index(-page)*$/, '$&-page')
  return `${siteUrl}${CARDS}${name}.png?v=${mark}`
}

/**
 * The path of the page that a card is for.
 *
 * @param {string} pathname - The card's path on the site, without its mark.
 * @returns {string|undefined} The page's path; nothing for another file.
 */
const cardPage = (pathname) => {
  const [, page] = pathname.match(/^\/og(\/.+)\.png$/) || []
  if (!page || page === '/index') return page && '/'
  return page.replace(/^(\/index(?:-page)*)-page$/, '$1')
}

module.exports = {
  absoluteUrl,
  cardPage,
  cardUrl,
  fingerprint,
  linkUrl,
  pageUrl,
  trimSlashes,
}
