const { readSite } = require('./build/content')
const files = require('./build/serve')
const { resolveCards } = require('./cards/options')
const { createPainter } = require('./cards/painter')
const { resolveOptions } = require('./options')

/**
 * The files and share cards of a site, for a server of its own.
 *
 * @param {object} seo - The options, as in `druxt.seo`.
 * @param {object} [site] - The site around them.
 * @param {string} [site.baseUrl] - Drupal's address, to read `content` from.
 * @param {string} [site.endpoint] - The path of its JSON:API.
 * @param {object} [site.prefixes] - Druxt's URL prefix for each language.
 * @param {Function} [site.render] - Gives the HTML of a page by its path, or
 *   nothing. Share cards need it.
 * @param {string} [site.rootDir] - The root of the site.
 * @param {string} [site.srcDir] - The folder that `~` stands for.
 * @param {Function} [site.log] - Takes a line about something that failed.
 * @param {object} [site.build] - The Nuxt instance.
 * @returns {object} `handle(request, response, next)`, which leaves every
 *   other request to `next`; `documents()`; `build(name)`, which gives one
 *   file; `draw(page)`; `mark`, the mark of the design; and `close()`.
 */
const createFiles = (
  seo,
  { render, rootDir = process.cwd(), srcDir = rootDir, log, ...drupal } = {}
) => {
  const options = resolveOptions(seo)
  const { languages, content, documents } = options
  const cards = options.cards && resolveCards(options, { rootDir, srcDir })
  const painter = cards ? createPainter(cards, { warn: log }) : {}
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
      cards: cards && render && cards.mark,
      render,
      draw: painter.draw,
      log,
    }),
    read,
    draw: painter.draw,
    mark: cards ? cards.mark : '',
    close: () => painter.close && painter.close(),
  }
}

module.exports = { createFiles }
