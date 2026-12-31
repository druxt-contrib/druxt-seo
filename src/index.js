const { join } = require('path')
const addFiles = require('./build/generate')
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

  const { siteUrl, name, title, description, card, twitter } = options
  this.addPlugin({
    src: join(__dirname, 'templates/plugin.js'),
    fileName: 'druxt-seo.js',
    options: {
      head: join(__dirname, 'lib/head.js'),
      seo: { siteUrl, name, title, description, card, twitter },
    },
  })

  this.options.build.transpile = [
    ...(this.options.build.transpile || []),
    '@druxt-contrib/seo',
  ]

  // Druxt's router adds its routes when every module is done, so this waits
  // for the build, and takes only those that still have the router's own page.
  const routerPage = join(this.options.buildDir, 'components/druxt-router.js')
  this.nuxt.hook('build:before', () => {
    this.extendRoutes((routes) => {
      for (const route of routes) {
        if (route.component === routerPage) {
          route.component = join(__dirname, 'runtime/DruxtSeoPage.vue')
        }
      }
    })
  })

  addFiles(this.nuxt, this.options, options)
}

module.exports = DruxtSeoModule
module.exports.meta = { name: '@druxt-contrib/seo' }
