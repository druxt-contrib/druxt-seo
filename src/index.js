const { join } = require('path')
const addFiles = require('./build/generate')
const { addCardPage, createRender } = require('./cards/page')
const { resolveOptions } = require('./options')
const { DruxtSeoCardMixin } = require('./lib/card-mixin')
const { createFiles } = require('./server')

/** Where a site's pictures are, by how their addresses start. */
const pictureFolders = ({ build, buildDir, dir = {}, router = {}, srcDir }) => {
  const base = (router.base || '/').replace(/\/$/, '')
  const { publicPath = '/_nuxt/' } = build
  const built = join(buildDir, 'dist/client')
  const own = join(srcDir, dir.static || 'static')
  return [
    [publicPath, built],
    [`${base}${publicPath}`, built],
    [`${base}/`, own],
  ]
}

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
    rootDir,
    srcDir,
    folders: pictureFolders(this.options),
    render: createRender(this.nuxt, options.siteUrl),
    // A design changes from one request to the next while it is made.
    keep: this.options.dev ? 0 : undefined,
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
  const plugin = {
    // A path of Windows has backslashes, which a string in code escapes.
    head: JSON.stringify(join(__dirname, 'lib/head.js')),
    design: '',
  }
  this.addPlugin({
    src: join(__dirname, 'templates/plugin.js'),
    fileName: 'druxt-seo.js',
    options: plugin,
  })

  this.options.build.transpile = [
    ...(this.options.build.transpile || []),
    '@druxt-contrib/seo',
  ]

  // A component that imports from the package gets what is for components, and
  // not this file: Nuxt's build for the server goes by the package's `main`.
  this.extendBuild(({ resolve }) => {
    resolve.alias['@druxt-contrib/seo$'] = join(__dirname, 'lib/card-mixin.js')
  })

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

  if (options.cards) addCardPage(this, plugin)

  // Beside the pages of `nuxt generate`, or for each request to a server.
  addFiles(this.nuxt, this.options, options, files)
  this.addServerMiddleware(files.handle)
  this.nuxt.hook('close', files.close)
}

module.exports = DruxtSeoModule
// For a test of a site's own component, which loads this file.
module.exports.DruxtSeoCardMixin = DruxtSeoCardMixin
module.exports.meta = { name: '@druxt-contrib/seo' }
