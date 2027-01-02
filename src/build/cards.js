const { sectionOf } = require('../lib/text')
const { shareTitleOf } = require('../lib/head')
const { cardPage, pageUrl } = require('../lib/urls')
const { headTags } = require('./sitemap')

/** What can stand between a title and the name of a site. */
const SEPARATORS = ['|', '-', '–', '—', '·', '•', ':', '»']

/** A page's title without what its share title adds. */
const titleOf = (options, shareTitle) => {
  // A mark that no site has in its name, to see what goes around a title.
  const [before, after] = shareTitleOf(options, {}, '\0').split('\0')
  if (shareTitle.startsWith(before) && shareTitle.endsWith(after)) {
    return shareTitle.slice(before.length, shareTitle.length - after.length)
  }
  // Drupal's Metatag puts the name of the site after the title as well.
  const end = SEPARATORS.map((mark) => ` ${mark} ${options.name}`).find(
    (text) => shareTitle.endsWith(text)
  )
  return end ? shareTitle.slice(0, -end.length) : shareTitle
}

/**
 * What to draw on the card that a page names in its head, so that the picture
 * says what the page does.
 *
 * @param {string} [html] - The page.
 * @param {object} options - The module's options.
 * @returns {object|undefined} The card's `address` on the site, without the
 *   site's own, and the page's `title`, `description`, `path`, `url` and
 *   `label`; nothing where the page names another picture.
 */
const cardOf = (html, options) => {
  const { siteUrl, sections } = options
  const tags = headTags(html || '', 'meta')
  const read = (name) =>
    (tags.find(({ property }) => property === name) || {}).content || ''
  const image = read('og:image')
  if (!image.startsWith(`${siteUrl}/`)) return undefined
  const address = image.slice(siteUrl.length)
  const [pathname, mark] = address.split('?v=')
  const path = cardPage(pathname)
  if (!path || !mark) return undefined

  const own = decodeURI(path)
  return {
    address,
    title: titleOf(options, read('og:title')),
    description: read('og:description'),
    url: read('og:url'),
    path: own,
    label: sectionOf(sections, own).label || '',
  }
}

/** The document of a page, by its path in any spelling. */
const documentOf = (documents, path) => {
  const url = pageUrl('', path)
  return documents.find((document) => pageUrl('', document.path) === url)
}

module.exports = { cardOf, documentOf }
