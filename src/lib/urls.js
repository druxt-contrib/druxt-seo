/** One spelling of a path, from either an encoded or a plain one. */
const encode = (path) => {
  try {
    return encodeURI(decodeURI(path))
  } catch {
    // A bare `%`, so it was never encoded.
    return encodeURI(path)
  }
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

module.exports = { absoluteUrl, pageUrl }
