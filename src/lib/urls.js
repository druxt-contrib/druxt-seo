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
 * The address of a page on the site, one for each page: without a trailing
 * slash, except for the home page.
 *
 * @param {string} siteUrl - The site's own address, with any folder it is in.
 * @param {string} path - The page's path.
 * @returns {string} The page's full address.
 */
const pageUrl = (siteUrl, path) =>
  siteUrl + (encode(String(path || '')).replace(/\/+$/, '') || '/')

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

module.exports = { absoluteUrl, linkUrl, pageUrl }
