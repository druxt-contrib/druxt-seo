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
    addLayout: jest.fn(),
    addPlugin: jest.fn(),
    addServerMiddleware: jest.fn(),
    addTemplate: jest.fn(),
    extendBuild: jest.fn(),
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
    call: async (name, ...values) => {
      for (const [hook, fn] of hooks) if (hook === name) await fn(...values)
    },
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

/** The page that a card is drawn from, as Nuxt renders it. */
const cardHtml = '<div id="druxt-seo-card"><p>Tea</p></div>'

test('names itself', () => {
  expect(SeoModule.meta.name).toBe('@druxt-contrib/seo')
  const { props } = SeoModule.DruxtSeoCardMixin
  expect(Object.keys(props)).toContain('entity')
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
    const pages = { '/away': { error: { statusCode: 500, message: 'Away' } } }
    // What Nuxt has for a page while its first build in `nuxt dev` runs.
    pages['/early'] = false
    const renderRoute = jest.fn(async (path, { druxtSeoCard }) =>
      druxtSeoCard
        ? { html: cardHtml }
        : (pages[path] ?? { error: { statusCode: 404 } })
    )
    const site = await start({ cards: true }, { renderRoute })
    const { meta } = buildHead(site.druxtSeo, { path: '/tea', title: 'Tea' })
    const { content } = meta.find(({ hid }) => hid === 'og:image')
    pages['/tea'] = {
      html: `<head><meta property="og:image" content="${content}"><meta property="og:title" content="Tea"></head>`,
    }
    pages['/old'] = { html: pages['/tea'].html, redirected: { path: '/tea' } }

    const card = await site.get(content.replace('https://a.test', ''))
    expect(card.status).toBe(200)
    expect(card.body).toContain('PNG')
    expect((await site.get('/og/none.png?v=1')).status).toBe(404)
    expect((await site.get('/og/old.png?v=1')).status).toBe(404)
    // One that Drupal can't answer for now can have a card later.
    expect((await site.get('/og/away.png?v=1')).status).toBe(503)

    expect((await site.get('/og/early.png?v=1')).status).toBe(503)

    const [[, visit], [path, { druxtSeoCard }]] = renderRoute.mock.calls
    // A site's plugins read the request of a page, which here is nobody's.
    expect(visit.req.url).toBe('/tea')
    expect(visit.req.headers).toEqual({ host: 'a.test' })
    expect(typeof visit.res.setHeader).toBe('function')
    expect(visit).not.toHaveProperty('druxtSeoCard')
    expect(path).toMatch(/^\/_druxt-seo\/card\//)
    expect(druxtSeoCard).toMatchObject({
      page: { title: 'Tea', path: '/tea' },
      site: { name: 'Shop', host: 'a.test' },
      colors: { background: '#ffffff' },
    })
    await site.container.nuxt.close()
    await site.close()
  })
})

describe('the page of a card', () => {
  const { mkdtempSync, writeFileSync } = require('fs')
  const { join } = require('path')

  test("comes before Druxt's own, which take every path", async () => {
    const { container, routes } = await setUp({ ...seo, cards: true })
    const [card] = await routes()
    expect(card.path).toBe('/_druxt-seo/card/:id')
    expect(existsSync(card.component)).toBe(true)
    const [[{ src }, name]] = container.addLayout.mock.calls
    expect(existsSync(src)).toBe(true)
    expect(name).toBe('druxt-seo-card')
  })

  test("is what a site's components get from the package", async () => {
    const { container } = await setUp(seo)
    const config = { resolve: { alias: { '~': '/site' } } }
    container.extendBuild.mock.calls.forEach(([extend]) => extend(config))
    // Not the Nuxt module, which is for Node.
    const { '@druxt-contrib/seo$': file, '~': own } = config.resolve.alias
    expect(Object.keys(require(file))).toEqual(['DruxtSeoCardMixin'])
    expect(own).toBe('/site')
  })

  test('is not there for a site without cards', async () => {
    const { container, routes } = await setUp(seo)
    expect((await routes()).map(({ path }) => path).join()).not.toContain('seo')
    expect(container.addLayout).not.toHaveBeenCalled()
  })

  test('has another mark for a wrapper that changes', async () => {
    const dir = mkdtempSync(join(require('os').tmpdir(), 'seo-'))
    const filePath = join(dir, 'default.vue')
    const { call, plugin } = await setUp({ ...seo, cards: true })
    const markOf = async (text) => {
      writeFileSync(filePath, text)
      await call('components:extend', [
        { pascalName: 'DruxtSeoCardDefault', filePath },
        { pascalName: 'Other', filePath: '/none.vue' },
      ])
      return plugin().options.design
    }
    const first = await markOf('a')
    expect(first).toMatch(/^\w+$/)
    expect(await markOf('b')).not.toBe(first)
    expect(await markOf('a')).toBe(first)
  })
})
