const { createServer } = require('http')

const LANGUAGE = 'configurable_language--configurable_language'

/**
 * A small Drupal: answers JSON:API from lists of resources.
 *
 * @param {object} resources - Lists of resources by type, or by
 *   `<prefix>:<type>` where a language has its own.
 * @param {object} [options] - Options.
 * @param {number} [options.limit] - Resources on a page of a list.
 * @param {object[]} [options.included] - What every list includes.
 * @param {object} [options.languages] - Its URL prefix for each language.
 * @param {object} [options.home] - What its router says of the front page.
 * @param {Function} [options.answer] - `(url, response)`; returns true for a
 *   request it has dealt with.
 * @returns {Promise<object>} Its `baseUrl`, the `requests` it had and
 *   `close()`.
 */
module.exports = async (
  resources,
  { limit = 50, included, languages, home, answer = () => false } = {}
) => {
  const requests = []
  const server = createServer((request, response) => {
    const url = new URL(request.url, `http://${request.headers.host}`)
    requests.push({ url, headers: request.headers })
    if (answer(url, response)) return

    const send = (status, data) => {
      const [, first] = url.pathname.split('/')
      const own = Object.entries(languages || {}).find(
        ([, prefix]) => prefix === (languages[first] ? first : '')
      )
      response.writeHead(status, {
        'Content-Type': 'application/vnd.api+json',
        ...(own ? { 'Content-Language': own[0] } : {}),
      })
      response.end(JSON.stringify(data))
    }
    if (url.pathname.endsWith('/router/translate-path')) {
      return send(home ? 200 : 404, home || {})
    }

    const [, prefix, type] =
      url.pathname.match(/^(?:\/(\w\w))?\/jsonapi(?:\/(.+))?$/) || []
    const types = Object.keys(resources).map((key) => key.split(':').pop())
    const base = `${url.origin}${prefix ? `/${prefix}` : ''}/jsonapi`
    if (!type) {
      const links = { self: { href: base } }
      for (const name of types) {
        links[name] = { href: `${base}/${name.replace('--', '/')}` }
      }
      if (languages) links[LANGUAGE] = { href: `${base}/languages` }
      return send(200, { data: [], links })
    }

    if (languages && type === 'languages') {
      return send(200, {
        data: Object.keys(languages).map((langcode) => ({
          attributes: { drupal_internal__id: langcode },
        })),
      })
    }

    const name = type.replace('/', '--')
    const list = resources[`${prefix}:${name}`] || resources[name]
    if (!list) return send(404, {})
    const offset = Number(url.searchParams.get('page[offset]') || 0)
    const next = new URL(url)
    next.searchParams.set('page[offset]', offset + limit)
    send(200, {
      data: list.slice(offset, offset + limit),
      included,
      links: offset + limit < list.length ? { next: { href: next.href } } : {},
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => {
      server.closeAllConnections && server.closeAllConnections()
      return new Promise((resolve) => server.close(resolve))
    },
  }
}
