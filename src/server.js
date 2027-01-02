const { join } = require('path')
const { readSite } = require('./build/content')
const files = require('./build/serve')
const { resolveCards } = require('./cards/options')
const { CARD_PATH } = require('./cards/page')
const { createPainter } = require('./cards/painter')
const { resolveOptions } = require('./options')

/** A document without its text, as the data that a page can be sent with. */
const factsOf = (document) =>
  JSON.parse(
    JSON.stringify({ ...document, html: undefined, markdown: undefined })
  )

/**
 * The files and share cards of a site, for a server of its own.
 *
 * @param {object} seo - The options, as in `druxt.seo`.
 * @param {object} [site] - The site around them.
 * @param {string} [site.baseUrl] - Drupal's address, to read `content` from.
 * @param {string} [site.endpoint] - The path of its JSON:API.
 * @param {object} [site.prefixes] - Druxt's URL prefix for each language.
 * @param {Function} [site.render] - Gives the HTML of a page, or nothing:
 *   `render(path, context)`, as Nuxt's `renderRoute` takes them. Share cards
 *   need it, and the module in that Nuxt site.
 * @param {string} [site.rootDir] - The root of the site.
 * @param {string} [site.srcDir] - The folder that `~` stands for.
 * @param {Function} [site.log] - Takes a line about something that failed.
 * @param {Array[]} [site.folders] - Folders with pictures for cards, each
 *   after the start of the addresses in it, such as `['/', 'static']`.
 * @param {number} [site.keep] - The most cards to hold.
 * @returns {object} `handle(request, response, next)`, which leaves every
 *   other request to `next`; `documents()`; `build(name)`, which gives one
 *   file; `draw(page)`; `mark`, the mark of the design; and `close()`.
 */
const createFiles = (
  seo,
  {
    render,
    rootDir = process.cwd(),
    srcDir = rootDir,
    folders = [['/', join(srcDir, 'static')]],
    keep,
    log,
    ...drupal
  } = {}
) => {
  const options = resolveOptions(seo)
  const { languages, content, documents } = options
  const cards = options.cards && resolveCards(options, { rootDir, srcDir })
  const painter = cards
    ? createPainter(cards, { warn: log, folders, baseUrl: drupal.baseUrl })
    : {}

  /** Draws what the site shows for a page's card. */
  const draw = async ({ title, description, path, url, label, document }) => {
    const page = { title, description, path, url, label }
    if (document) page.document = factsOf(document)
    const card = { ...cards.settings, page }
    const html = await render(CARD_PATH, { druxtSeoCard: card })
    return painter.draw({ path, html: html || '' })
  }

  const read = () =>
    readSite({
      ...drupal,
      // A site that has all of its content needs no Druxt.
      client:
        content.length || languages.length
          ? require('./build/druxt')
          : undefined,
      languages,
      content,
      documents: documents || undefined,
    })
  return {
    ...files.createFiles({
      options,
      read,
      cards: Boolean(cards && render),
      render,
      draw,
      keep,
      log,
    }),
    read,
    draw,
    mark: cards ? cards.mark : '',
    close: () => painter.close && painter.close(),
  }
}

module.exports = { createFiles }
