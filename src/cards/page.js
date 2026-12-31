const { readFileSync } = require('fs')
const { IncomingMessage, ServerResponse } = require('http')
const { join } = require('path')
const { Socket } = require('net')
const { fingerprint } = require('../lib/urls')

/** The path of the page that cards are drawn from. Its last part is unused. */
const CARD_PATH = '/_druxt-seo/card/1'

/**
 * A visit by nobody, for a site whose plugins read the request. It has no
 * cookies: what it gets is for everyone.
 */
const visit = (url, host) => {
  const req = new IncomingMessage(new Socket())
  Object.assign(req, { method: 'GET', url, headers: { host } })
  return { req, res: new ServerResponse(req) }
}

/**
 * A function that gives the HTML of a page of a Nuxt site.
 *
 * @param {object} nuxt - The Nuxt instance.
 * @param {string} siteUrl - The site's own address.
 * @returns {Function} `render(path, context)`.
 */
const createRender =
  (nuxt, siteUrl) =>
  async (path, context = {}) => {
    const page = await nuxt.server.renderRoute(path, {
      ...visit(path, new URL(siteUrl).host),
      ...context,
    })
    if (!page) throw new Error('Nuxt is still building the site.')
    const { error, html, redirected } = page
    // A page that isn't there has no card. Any other fault can pass.
    if (error && (context.druxtSeoCard || error.statusCode >= 500)) {
      throw new Error(error.message)
    }
    return error || redirected ? undefined : html
  }

/**
 * Adds the page that cards are drawn from. Only the module can open it.
 *
 * @param {object} container - Nuxt's module container.
 * @param {object} plugin - The options of the module's plugin, which get
 *   `design`, a mark of the site's own wrapper components.
 */
const addCardPage = (container, plugin) => {
  const runtime = join(__dirname, '../runtime')
  container.addLayout(
    {
      src: join(runtime, 'DruxtSeoCardLayout.vue'),
      fileName: 'druxt-seo-card.vue',
    },
    'druxt-seo-card'
  )
  container.nuxt.hook('components:extend', (components) => {
    plugin.design = fingerprint(
      components
        .filter(({ pascalName }) => /^DruxtSeoCard/.test(pascalName))
        .map(({ filePath }) => readFileSync(filePath, 'utf8'))
        .join('\n')
    )
  })
  container.nuxt.hook('build:before', () => {
    container.extendRoutes((routes) => {
      // `nuxt generate` makes no page of a route with a parameter.
      routes.unshift({
        name: 'druxt-seo-card',
        path: '/_druxt-seo/card/:id',
        component: join(runtime, 'DruxtSeoCardPage.vue'),
      })
    })
  })
}

module.exports = { CARD_PATH, addCardPage, createRender }
