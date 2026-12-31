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
      rootDir: '/site',
      srcDir: '/site',
      dir: { pages: 'pages' },
      druxt: { baseUrl: drupal.baseUrl, prefixes: { en: 'en' }, seo },
    },
    nuxt: { options: { build: {} }, hook: (...hook) => hooks.push(hook) },
    addModule: jest.fn(),
    addPlugin: jest.fn(),
    addServerMiddleware: jest.fn(),
    addTemplate: jest.fn(),
    extendRoutes: (fn) => extensions.push(fn),
  }
  const run = [
    () => RouterModule.call(container),
    () => SeoModule.call(container, moduleOptions),
  ]
  for (const module of routerFirst ? run : run.reverse()) await module()
  container.nuxt.close = async () => {
    for (const [hook, fn] of hooks) if (hook === 'close') await fn()
  }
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
    'cards',
    'description',
    'language',
    'name',
    'sections',
    'shareTitle',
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

describe('a site that runs on a server', () => {
  const { createServer } = require('http')
  const start = async (options, server) => {
    const { container } = await setUp({ ...seo, ...options })
    container.nuxt.server = server
    const [[handler]] = container.addServerMiddleware.mock.calls
    const http = createServer((request, response) =>
      handler(request, response, () => {
        response.statusCode = 404
        response.end()
      })
    )
    await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve))
    const get = (path) =>
      new Promise((resolve, reject) =>
        require('http')
          .get(
            {
              port: http.address().port,
              host: '127.0.0.1',
              path,
              agent: false,
            },
            (response) => {
              const chunks = []
              response.on('data', (chunk) => chunks.push(chunk))
              response.on('end', () =>
                resolve({
                  status: response.statusCode,
                  body: Buffer.concat(chunks).toString('latin1'),
                })
              )
            }
          )
          .on('error', reject)
      )
    const { druxtSeo } = container.options.publicRuntimeConfig
    const close = () => new Promise((resolve) => http.close(resolve))
    return { container, close, druxtSeo, get }
  }

  test('has its files when they are asked for', async () => {
    const documents = () => [{ path: '/tea', title: 'Tea' }]
    const site = await start({ documents })
    expect((await site.get('/llms.txt')).body).toContain('[Tea]')
    expect((await site.get('/sitemap.xml')).body).toContain('/tea</loc>')
    await site.close()
  })

  test('has a card for a page it can show', async () => {
    const { buildHead } = require('../src/lib/head')
    const pages = {}
    const renderRoute = jest.fn(async (path) => pages[path] || { error: {} })
    const site = await start({ cards: true }, { renderRoute })
    const { meta } = buildHead(site.druxtSeo, { path: '/tea', title: 'Tea' })
    const { content } = meta.find(({ hid }) => hid === 'og:image')
    pages['/tea'] = {
      html: `<head><meta property="og:image" content="${content}"></head>`,
    }
    pages['/old'] = { html: pages['/tea'].html, redirected: { path: '/tea' } }

    const card = await site.get(content.replace('https://a.test', ''))
    expect(card.status).toBe(200)
    expect(card.body).toContain('PNG')
    expect((await site.get('/og/none.png?v=1')).status).toBe(404)
    expect((await site.get('/og/old.png?v=1')).status).toBe(404)
    await site.container.nuxt.close()
    await site.close()
  })
})
