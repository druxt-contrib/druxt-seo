const { join } = require('path')
const addFiles = require('./build/generate')
const { resolveOptions } = require('./options')
const { createFiles } = require('./server')

/**
 * Nuxt 2 module: what search engines, share cards and assistants read of a
 * Druxt site.
 *
 * @param {object} [moduleOptions] - Options, over those in `druxt.seo`.
 */
function DruxtSeoModule(moduleOptions = {}) {
  const druxt = this.options.druxt || {}
  const seo = { ...druxt.seo, ...moduleOptions }
  const options = resolveOptions(seo)
  const { rootDir, srcDir } = this.options
  const files = createFiles(seo, {
    baseUrl: druxt.baseUrl,
    endpoint: druxt.endpoint,
    prefixes: druxt.prefixes,
    build: this.nuxt,
    rootDir,
    srcDir,
    render: async (path) => {
      const page = await this.nuxt.server.renderRoute(path, {})
      return page.error || page.redirected ? undefined : page.html
    },
  })

  // What a head needs, for the browser as well. Nuxt reads it for each page,
  // so a build that is used again has the address of today.
  const { siteUrl, name, title, description, card, twitter } = options
  const { shareTitle, sections, languages } = options
  this.options.publicRuntimeConfig = {
    ...this.options.publicRuntimeConfig,
    druxtSeo: {
      siteUrl,
      name,
      title,
      shareTitle,
      description,
      card,
      cards: files.mark,
      twitter,
      sections,
      language: languages[0],
    },
  }
  this.addPlugin({
    src: join(__dirname, 'templates/plugin.js'),
    fileName: 'druxt-seo.js',
    options: { head: join(__dirname, 'lib/head.js') },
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

  // Beside the pages of `nuxt generate`, or for each request to a server.
  addFiles(this.nuxt, this.options, options, files)
  this.addServerMiddleware(files.handle)
  this.nuxt.hook('close', files.close)
}

module.exports = DruxtSeoModule
module.exports.meta = { name: '@druxt-contrib/seo' }
