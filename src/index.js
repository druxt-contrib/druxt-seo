const { join } = require('path')
const { resolveOptions } = require('./options')

/**
 * Nuxt 2 module: what search engines, share cards and assistants read of a
 * Druxt site.
 *
 * @param {object} [moduleOptions] - Options, over those in `druxt.seo`.
 */
function DruxtSeoModule(moduleOptions = {}) {
  const options = resolveOptions({
    ...(this.options.druxt || {}).seo,
    ...moduleOptions,
  })

  const { siteUrl, name, title, description, card, twitter, languages } =
    options
  this.addPlugin({
    src: join(__dirname, 'templates/plugin.js'),
    fileName: 'druxt-seo.js',
    options: {
      head: join(__dirname, 'lib/head.js'),
      seo: { siteUrl, name, title, description, card, twitter, languages },
    },
  })

  this.options.build.transpile = [
    ...(this.options.build.transpile || []),
    '@druxt-contrib/seo',
  ]

  // Every module has run by the time a build starts, so Druxt's routes are
  // there wherever this one is in the list.
  this.nuxt.hook('build:before', () => {
    this.extendRoutes((routes) => {
      for (const route of routes) {
        if (
          String(route.name).startsWith('druxt-router') &&
          /[\\/]druxt-router[\\/]/.test(route.component)
        ) {
          route.component = join(__dirname, 'runtime/DruxtSeoPage.vue')
        }
      }
    })
  })
}

module.exports = DruxtSeoModule
module.exports.meta = { name: '@druxt-contrib/seo' }
