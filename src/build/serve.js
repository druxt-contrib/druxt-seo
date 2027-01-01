const { cardPage } = require('../lib/urls')
const { cardOf, documentOf } = require('./cards')
const { buildLlms, buildLlmsFull } = require('./llms')
const { buildRobots, buildSitemap, isOpen, listPages } = require('./sitemap')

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
    build: (options, { documents }) =>
      buildLlms(options, documents.filter(isOpen(options))),
  },
  'llms-full.txt': {
    type: TEXT,
    build: (options, { documents }) =>
      buildLlmsFull(options, documents.filter(isOpen(options))),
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
 * @param {boolean} [parts.cards] - Whether cards are drawn.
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
  let problem
  let reading

  /** The site, read again when its time is up. One read serves all who wait. */
  const load = async () => {
    if (Date.now() < until) {
      if (site) return site
      throw problem
    }
    reading =
      reading ||
      read()
        .then((found) => {
          site = found
          until = Date.now() + maxAge * 1000
        })
        .catch((error) => {
          log(`Could not read the site. ${error.message}`)
          problem = error
          until = Date.now() + RETRY * 1000
          // An old file is better than none: a search engine that finds no
          // sitemap can forget the pages in it.
          if (!site) throw error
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

  /** What the site says of a page, which its card can show. */
  const factsFor = async (path) => {
    const site = await load().catch(() => undefined)
    const document = site && documentOf(site.documents, path)
    return {
      // Without an answer from Drupal, nobody knows if the page has one.
      isKnown: !!site,
      document,
      facts: document && JSON.stringify({ ...document, html: undefined }),
    }
  }

  // Cards by address, the one that was used last at the end.
  const drawn = new Map()
  const drawing = new Map()

  const drawCard = async (card) => {
    const { document, ...known } = await factsFor(card.path)
    const held = { picture: await draw({ ...card, document }), ...known }
    if (!keep) return held
    drawn.set(card.address, held)
    if (drawn.size > keep) drawn.delete(drawn.keys().next().value)
    return held
  }

  /** A card from before, while its page's document says the same. */
  const heldCard = async (address, path) => {
    const held = drawn.get(address)
    if (!held || (held.isKnown && !held.facts)) return held
    const { facts, isKnown } = await factsFor(path)
    // Without an answer from Drupal, the one there is will do.
    if (facts && facts !== held.facts) return undefined
    held.isKnown = held.isKnown || isKnown
    return held
  }

  const sendCard = async (address, request, response, next) => {
    const [pathname] = address.split('?')
    let card = { address, held: await heldCard(address, cardPage(pathname)) }
    if (!card.held) {
      // Requests for a new card come together, and share the work.
      if (!drawing.has(address)) {
        const work = render(cardPage(pathname))
          .then((html) => cardOf(html, options))
          .then(async (found) => {
            if (!found || found.address.split('?')[0] !== pathname) return
            const held =
              (await heldCard(found.address, found.path)) ||
              (await drawCard(found))
            return { address: found.address, held }
          })
          .finally(() => drawing.delete(address))
        drawing.set(address, work)
      }
      card = await drawing.get(address)
      if (!card) return next()
    }
    const { picture, facts, isKnown } = card.held
    if (drawn.delete(card.address)) drawn.set(card.address, card.held)
    // The address of a card changes when its page does. A document can change
    // without the page, so a card that had one is good for as long as a file.
    const lasting =
      card.address === address && isKnown && !facts
        ? 'public, max-age=31536000, immutable'
        : brief
    send(request, response, picture, {
      'Content-Type': 'image/png',
      'Cache-Control': keep ? lasting : 'no-store',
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
      if (error !== problem) {
        log(`Could not make ${pathname}. ${error.message}`)
      }
      // Another part of the site's server gave up on this one.
      if (response.headersSent) return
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
