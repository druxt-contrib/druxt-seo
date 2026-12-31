const { cardPage } = require('../lib/urls')
const { cardOf, documentOf } = require('./cards')
const { buildLlms, buildLlmsFull } = require('./llms')
const { buildRobots, buildSitemap, listPages } = require('./sitemap')

const TEXT = 'text/plain; charset=utf-8'

/** Seconds to wait before Drupal is asked again after it failed. */
const RETRY = 30

/** Each file: its type, and how it is made of a site. */
const FILES = {
  'sitemap.xml': {
    type: 'application/xml; charset=utf-8',
    build: (options, site) => buildSitemap(options, listPages(options, site)),
  },
  'robots.txt': { type: TEXT, build: buildRobots, alone: true },
  'llms.txt': {
    type: TEXT,
    build: (options, { documents }) => buildLlms(options, documents),
  },
  'llms-full.txt': {
    type: TEXT,
    build: (options, { documents }) => buildLlmsFull(options, documents),
  },
}

/**
 * The files of a site that runs on a server, made when they are asked for, so
 * that what is new in Drupal is in them without a build.
 *
 * @param {object} parts - What it works with.
 * @param {object} parts.options - The module's options.
 * @param {Function} parts.read - Reads the site, as `readSite` does.
 * @param {string[]} [parts.names] - The files to serve.
 * @param {string} [parts.cards] - The mark of the design, where cards are
 *   drawn.
 * @param {Function} [parts.render] - Gives the HTML of a page, by its path.
 * @param {Function} [parts.draw] - Draws a card, as `createPainter` does.
 * @param {number} [parts.keep] - The most cards to hold.
 * @param {Function} [parts.log] - Takes a line about something that failed.
 * @returns {object} `handle(request, response, next)`, `documents()`, the
 *   site's documents as the files have them, and `build(name)`, one file.
 */
const createFiles = ({
  options,
  read,
  names = Object.keys(FILES),
  cards,
  render,
  draw,
  keep = 200,
  log = (line) => console.warn(`[@druxt-contrib/seo] ${line}`),
}) => {
  const { maxAge, content, documents: own } = options
  const hasText = Boolean(content.length || own)
  const served = names.filter((name) => hasText || !name.startsWith('llms'))
  const brief = `public, max-age=${maxAge}`
  let site
  let until = 0
  let reading

  /** The site, read again when its time is up. One read serves all who wait. */
  const load = async () => {
    if (site && Date.now() < until) return site
    reading =
      reading ||
      read()
        .then((found) => {
          site = found
          until = Date.now() + maxAge * 1000
        })
        .catch((error) => {
          log(`Could not read the site. ${error.message}`)
          // An old file is better than none: a search engine that finds no
          // sitemap can forget the pages in it.
          if (!site) throw error
          until = Date.now() + RETRY * 1000
        })
        .finally(() => (reading = undefined))
    await reading
    return site
  }

  const build = async (name) => {
    const file = FILES[name]
    return file.build(options, file.alone ? undefined : await load())
  }

  const headers = (name) => ({
    'Content-Type': FILES[name].type,
    'Cache-Control': brief,
  })

  const send = (request, response, body, headers) => {
    response.writeHead(200, {
      'Content-Length': Buffer.byteLength(body),
      ...headers,
    })
    response.end(request.method === 'HEAD' ? undefined : body)
  }

  // Cards by address, the one that was used last at the end.
  const drawn = new Map()
  const drawing = new Map()

  const drawCard = async (card) => {
    const { documents } = await load().catch(() => ({ documents: [] }))
    const document = documentOf(documents, card.path)
    const picture = await draw({ ...card, document })
    drawn.set(card.address, picture)
    if (drawn.size > keep) drawn.delete(drawn.keys().next().value)
    return picture
  }

  const sendCard = async (address, request, response, next) => {
    const [pathname] = address.split('?')
    let current = address
    if (!drawn.has(address)) {
      // Requests for a new card come together, and share the work.
      if (!drawing.has(address)) {
        const work = render(cardPage(pathname))
          .then((html) => cardOf(html, options))
          .then(async (card) => {
            if (!card || card.address.split('?')[0] !== pathname) return
            if (!drawn.has(card.address)) await drawCard(card)
            return card.address
          })
          .finally(() => drawing.delete(address))
        drawing.set(address, work)
      }
      current = await drawing.get(address)
      if (!current) return next()
    }
    const picture = drawn.get(current)
    drawn.delete(current)
    drawn.set(current, picture)
    send(request, response, picture, {
      'Content-Type': 'image/png',
      // The address of a card changes when the card does.
      'Cache-Control':
        current === address ? 'public, max-age=31536000, immutable' : brief,
    })
  }

  const handle = async (request, response, next) => {
    const { method, url } = request
    if (method !== 'GET' && method !== 'HEAD') return next()
    const [pathname] = url.split('?')
    const name = pathname.slice(1)
    const isCard = cards && cardPage(pathname)
    if (!isCard && !served.includes(name)) return next()
    try {
      if (isCard) return await sendCard(url, request, response, next)
      send(request, response, await build(name), headers(name))
    } catch (error) {
      if (isCard) log(`Could not draw ${pathname}. ${error.message}`)
      response.writeHead(503, { 'Content-Type': TEXT, 'Retry-After': RETRY })
      response.end('Not ready yet. Try again soon.')
    }
  }

  return {
    build,
    documents: async () => (await load()).documents,
    handle,
  }
}

module.exports = { createFiles }
