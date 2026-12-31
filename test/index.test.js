const { existsSync } = require('fs')
const SeoModule = require('../src')

/** The module in a Nuxt container, up to the start of a build. */
const setUp = async (seo, moduleOptions) => {
  const hooks = {}
  const extensions = []
  const container = {
    options: { build: {}, druxt: { baseUrl: 'https://drupal.test', seo } },
    nuxt: { hook: (name, fn) => (hooks[name] = fn) },
    addPlugin: jest.fn(),
    extendRoutes: (fn) => extensions.push(fn),
  }
  SeoModule.call(container, moduleOptions)
  return {
    container,
    hooks,
    routesAfter: async (routes) => {
      await hooks['build:before']()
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
  const [plugin] = container.addPlugin.mock.calls[0]
  expect(plugin.options.seo.name).toBe('Tea')
  expect(plugin.options.seo.siteUrl).toBe('https://a.test')
})

test('gives the browser what a head needs, and no more', async () => {
  const content = [{ type: 'node--article', label: 'Blog' }]
  const { container } = await setUp({ ...seo, content })
  const [{ src, options }] = container.addPlugin.mock.calls[0]
  expect(existsSync(src)).toBe(true)
  expect(Object.keys(options.seo).sort()).toEqual([
    'card',
    'description',
    'languages',
    'name',
    'siteUrl',
    'title',
    'twitter',
  ])
  expect(container.options.build.transpile).toContain('@druxt-contrib/seo')
})

test("puts its page on Druxt's routes alone", async () => {
  const { routesAfter } = await setUp(seo)
  const druxt =
    '/site/node_modules/druxt-router/dist/components/DruxtRouter.vue'
  const [cart, en, own] = await routesAfter([
    { name: 'cart', component: '/site/pages/cart.vue' },
    { name: 'druxt-router-en', component: druxt, meta: { langcode: 'en' } },
    { name: 'druxt-router', component: '/site/components/MyPage.vue' },
  ])
  expect(cart.component).toBe('/site/pages/cart.vue')
  expect(en.component).toMatch(/runtime\/DruxtSeoPage\.vue$/)
  expect(existsSync(en.component)).toBe(true)
  expect(en.meta).toEqual({ langcode: 'en' })
  // A site with a page of its own there meant it.
  expect(own.component).toBe('/site/components/MyPage.vue')
})
