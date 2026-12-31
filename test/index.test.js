/**
 * @jest-environment node
 */
const { existsSync } = require('fs')
const { default: RouterModule } = require('druxt-router/nuxt')
const SeoModule = require('../src')
const startDrupal = require('./drupal')

let drupal
beforeAll(async () => {
  drupal = await startDrupal({})
})
afterAll(() => drupal.close())

/**
 * This module and Druxt's router in a Nuxt container, up to the start of a
 * build.
 */
const setUp = async (seo, moduleOptions, routerFirst = true) => {
  const hooks = []
  const extensions = []
  const container = {
    options: {
      build: {},
      publicRuntimeConfig: { own: true },
      buildDir: '/site/.nuxt',
      srcDir: '/site',
      dir: { pages: 'pages' },
      druxt: { baseUrl: drupal.baseUrl, prefixes: { en: 'en' }, seo },
    },
    nuxt: { options: { build: {} }, hook: (...hook) => hooks.push(hook) },
    addModule: jest.fn(),
    addPlugin: jest.fn(),
    addTemplate: jest.fn(),
    extendRoutes: (fn) => extensions.push(fn),
  }
  const run = [
    () => RouterModule.call(container),
    () => SeoModule.call(container, moduleOptions),
  ]
  for (const module of routerFirst ? run : run.reverse()) await module()
  return {
    container,
    plugin: () =>
      container.addPlugin.mock.calls.find(
        ([{ fileName }]) => fileName === 'druxt-seo.js'
      )[0],
    routes: async (routes = []) => {
      for (const name of ['modules:done', 'build:before']) {
        for (const [hook, fn] of hooks) if (hook === name) await fn()
      }
      extensions.forEach((fn) => fn(routes))
      return routes
    },
  }
}
const seo = { siteUrl: 'https://a.test', name: 'Shop' }

test('names itself', () => {
  expect(SeoModule.meta.name).toBe('@druxt-contrib/seo')
})

test('stops for options that cannot work', async () => {
  await expect(setUp({ name: 'Shop' })).rejects.toThrow('druxt.seo.siteUrl')
})

test("takes the module's own options over those in druxt.seo", async () => {
  const { container } = await setUp(seo, { name: 'Tea' })
  const { druxtSeo } = container.options.publicRuntimeConfig
  expect(druxtSeo.name).toBe('Tea')
  expect(druxtSeo.siteUrl).toBe('https://a.test')
})

test('gives the browser what a head needs, and no more', async () => {
  const content = [{ type: 'node--article', label: 'Blog' }]
  const languages = ['en', 'es']
  const { container, plugin } = await setUp({ ...seo, content, languages })
  expect(existsSync(plugin().src)).toBe(true)
  // Nuxt reads this for each page, so a build that is used again with another
  // address has the new one.
  const { druxtSeo, own } = container.options.publicRuntimeConfig
  expect(own).toBe(true)
  expect(Object.keys(druxtSeo).sort()).toEqual([
    'card',
    'description',
    'language',
    'name',
    'siteUrl',
    'title',
    'twitter',
  ])
  expect(druxtSeo.language).toBe('en')
  expect(container.options.build.transpile).toContain('@druxt-contrib/seo')
})

test.each([
  ['after', true],
  ['before', false],
])("puts its page on Druxt's routes, listed %s it", async (_, routerFirst) => {
  const { routes } = await setUp(seo, {}, routerFirst)
  const own = { name: 'cart', component: '/site/pages/cart.vue' }
  const [cart, ...druxt] = await routes([own])
  expect(cart.component).toBe('/site/pages/cart.vue')
  expect(druxt.map(({ name }) => name)).toEqual([
    'druxt-router__en__home',
    'druxt-router__en',
    'druxt-router',
  ])
  for (const { component } of druxt) {
    expect(component).toMatch(/runtime\/DruxtSeoPage\.vue$/)
    expect(existsSync(component)).toBe(true)
  }
  expect(druxt[0].meta).toEqual({ langcode: 'en' })
})

test('leaves a page that a site gave to such a route', async () => {
  const { routes } = await setUp(seo)
  const component = '/site/components/MyPage.vue'
  const [own] = await routes([{ name: 'druxt-router', component }])
  expect(own.component).toBe(component)
})
