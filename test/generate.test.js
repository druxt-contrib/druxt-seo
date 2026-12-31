/**
 * @jest-environment node
 */
const {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('fs')
const { tmpdir } = require('os')
const { join } = require('path')
const SeoModule = require('../src')
const { buildHead } = require('../src/lib/head')
const { pageUrl } = require('../src/lib/urls')
const startDrupal = require('./drupal')

let dir
let drupal
let log
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'druxt-seo-'))
  mkdirSync(join(dir, 'dist'))
  mkdirSync(join(dir, 'static'))
  log = ['warn', 'info'].map((name) =>
    jest.spyOn(console, name).mockImplementation(() => {})
  )
  const node = (title, alias) => ({
    type: 'node--article',
    id: alias,
    attributes: {
      title,
      path: { alias },
      body: { processed: `<p>${title}</p>` },
    },
  })
  drupal = await startDrupal({
    'node--article': [node('Tea', '/tea'), node('Té', '/té')],
  })
})
afterEach(async () => {
  log.forEach((spy) => spy.mockRestore())
  rmSync(dir, { recursive: true })
  await drupal.close()
})

const seo = {
  siteUrl: 'https://a.test',
  name: 'Shop',
  content: [{ type: 'node--article', label: 'Blog' }],
}

/** The page that a card is drawn from. */
let card
beforeEach(() => {
  card = { html: '<div id="druxt-seo-card"><p>Tea</p></div>' }
})

/** The module in a site, and what `nuxt generate` calls. */
const setUp = (options = seo, { exclude = [], ...druxt } = {}) => {
  const hooks = {}
  const site = {
    options: {
      rootDir: dir,
      build: {},
      buildDir: join(dir, '.nuxt'),
      srcDir: dir,
      dir: { static: 'static' },
      generate: { dir: join(dir, 'dist'), exclude },
      druxt: { baseUrl: drupal.baseUrl, seo: options, ...druxt },
    },
    nuxt: {
      hook: (name, fn) => (hooks[name] = fn),
      server: { renderRoute: async () => card },
    },
    addLayout: () => {},
    addPlugin: () => {},
    addServerMiddleware: () => {},
    extendBuild: () => {},
    extendRoutes: () => {},
  }
  SeoModule.call(site)
  const { druxtSeo } = site.options.publicRuntimeConfig
  /** Writes these pages, as Nuxt does: known ones and those a module adds. */
  return async (known, { excluded = [], failed = [], empty = [] } = {}) => {
    const routes = known.map((route) => ({ route, payload: null }))
    await hooks['generate:before']()
    await hooks['generate:extendRoutes'](routes)
    for (const route of routes.map((each) => decodeURI(each.route))) {
      const link = `<link rel="canonical" href="${pageUrl('https://a.test', route)}">`
      const page = {
        route,
        errors: failed.includes(route) ? [{ error: new Error('404') }] : [],
        // Nuxt writes a page with no head for a redirect.
        html: empty.includes(route)
          ? ''
          : `<head>${link}${buildHead(druxtSeo, { path: route, title: route })
              .meta.filter((meta) => meta.property)
              .map(
                (meta) =>
                  `<meta property="${meta.property}" content="${meta.content}">`
              )
              .join('')}</head>`,
      }
      await hooks['generate:page'](page)
      if (excluded.includes(route)) continue
      await hooks['generate:routeCreated']({ route, errors: page.errors })
    }
    await hooks['generate:done']()
    return routes.map(({ route }) => decodeURI(route))
  }
}
const read = (name) => readFileSync(join(dir, 'dist', name), 'utf8')

test('generates the pages that nothing links to, once each', async () => {
  expect(await setUp()(['/', '/tea/'])).toEqual(['/', '/tea/', '/té'])
})

test("adds no page that the site's own options leave out", async () => {
  const documents = () =>
    ['/a', '/private/b', '/c d'].map((path) => ({ path, title: path }))
  const exclude = [/^\/private/g, '/c d']
  const generate = setUp({ ...seo, documents }, { exclude })
  expect(await generate(['/'])).toEqual(['/', '/a'])
  expect(read('llms.txt')).not.toContain('private')
})

test('writes the four files', async () => {
  await setUp()(['/'])
  expect(readdirSync(join(dir, 'dist')).sort()).toEqual([
    'llms-full.txt',
    'llms.txt',
    'robots.txt',
    'sitemap.xml',
  ])
  expect(read('llms.txt')).toContain('- [Tea](https://a.test/tea): Tea')
  expect(read('llms-full.txt')).toContain('Source: https://a.test/t%C3%A9')
  expect(read('sitemap.xml').match(/<loc>.*?<\/loc>/g)).toEqual([
    '<loc>https://a.test/</loc>',
    '<loc>https://a.test/t%C3%A9</loc>',
    '<loc>https://a.test/tea</loc>',
  ])
  expect(read('robots.txt')).toContain('Sitemap: https://a.test/sitemap.xml')
})

test("has the pages of the site's own, beside Drupal's", async () => {
  const documents = (found) => [
    { path: '/guide', title: 'Guide', changed: '2026-12-22T00:00:00Z' },
    ...found.filter(({ title }) => title === 'Tea'),
  ]
  expect(await setUp({ ...seo, documents })(['/'])).toEqual([
    '/',
    '/guide',
    '/tea',
  ])
  expect(read('sitemap.xml')).toContain(
    '<loc>https://a.test/guide</loc><lastmod>2026-12-22</lastmod>'
  )
  expect(read('llms.txt')).toContain('- [Guide](https://a.test/guide)')
})

test('leaves out of the sitemap what a document says to', async () => {
  const documents = () => [{ path: '/a', title: 'A', sitemap: false }]
  await setUp({ ...seo, documents })(['/'])
  expect(read('sitemap.xml')).not.toContain('https://a.test/a<')
  expect(read('llms.txt')).toContain('https://a.test/a')
})

describe('share cards', () => {
  const cards = { ...seo, cards: true }

  test('are drawn for each page that names one', async () => {
    await setUp(cards)(['/'], { excluded: ['/té'] })
    expect(readdirSync(join(dir, 'dist/og')).sort()).toEqual([
      'index.png',
      'tea.png',
    ])
    expect(read('og/tea.png')).toContain('PNG')
  })

  test('leave a file of the site as it is', async () => {
    mkdirSync(join(dir, 'dist/og'))
    writeFileSync(join(dir, 'dist/og/tea.png'), 'mine')
    await setUp(cards)(['/'])
    expect(read('og/tea.png')).toBe('mine')
  })

  test('stop the build when one cannot be drawn', async () => {
    card = { error: { statusCode: 404, message: 'no ink' } }
    await expect(setUp(cards)(['/'])).rejects.toThrow('no ink')
  })

  test('never leave the folder they are for', async () => {
    const documents = () => [{ path: '/..%2F..%2F_escape', title: 'Out' }]
    await setUp({ ...cards, documents })(['/'])
    expect(readdirSync(dir).sort()).toEqual(['dist', 'static'])
    expect(log[0].mock.calls.join()).toContain('escape')
  })
})

test("leaves out of the sitemap a page that wasn't written", async () => {
  await setUp()(['/'], { excluded: ['/tea'] })
  expect(read('sitemap.xml')).not.toContain('https://a.test/tea<')
})

test.each([
  ['failed', { failed: ['/tea'] }],
  ["wasn't written", { excluded: ['/tea'] }],
  ['is only a redirect', { empty: ['/tea'] }],
])(
  'leaves a page that %s out of the llms files, and says so',
  async (_, pages) => {
    await setUp()(['/'], pages)
    for (const name of ['llms.txt', 'llms-full.txt']) {
      expect(read(name)).not.toContain('https://a.test/tea')
      expect(read(name)).toContain('https://a.test/t%C3%A9')
    }
    const [[warning], ...more] = log[0].mock.calls
    expect(more).toEqual([])
    expect(warning).toContain('/tea')
    expect(warning).not.toContain('/t%C3%A9')
  }
)

test("reads Drupal's prefixes for the site's languages", async () => {
  await drupal.close()
  drupal = await startDrupal(
    { 'node--article': [] },
    { languages: { en: '', es: 'es' } }
  )
  await setUp({ ...seo, languages: ['en', 'es'] })(['/'])
  const lists = drupal.requests.map(({ url }) => url.pathname)
  expect(lists).toContain('/jsonapi/node/article')
  expect(lists).toContain('/es/jsonapi/node/article')
})

test('does without the llms files, and Drupal, for a site that lists nothing', async () => {
  await setUp({ ...seo, content: [] })(['/'])
  expect(readdirSync(join(dir, 'dist')).sort()).toEqual([
    'robots.txt',
    'sitemap.xml',
  ])
  expect(drupal.requests).toEqual([])
})

test("keeps a site's own file, and says so", async () => {
  writeFileSync(join(dir, 'static/robots.txt'), 'mine')
  writeFileSync(join(dir, 'dist/robots.txt'), 'mine')
  await setUp()(['/'])
  expect(read('robots.txt')).toBe('mine')
  expect(log[0].mock.calls.join()).toContain('static/robots.txt')
})

test("never uses the site's own credentials", async () => {
  await setUp(seo, {
    axios: { headers: { Authorization: 'Bearer secret', Cookie: 'a=b' } },
  })(['/'])
  expect(drupal.requests.length).toBeGreaterThan(0)
  for (const { headers } of drupal.requests) {
    expect(headers).not.toHaveProperty('authorization')
    expect(headers).not.toHaveProperty('cookie')
  }
})

test('reads Drupal again for the next run', async () => {
  const generate = setUp()
  await generate(['/'])
  const first = drupal.requests.length
  await generate(['/'])
  expect(drupal.requests.length).toBe(first * 2)
  expect(read('sitemap.xml').match(/<loc>/g)).toHaveLength(3)
})

test('stops the build when Drupal does not answer', async () => {
  const generate = setUp({ ...seo, content: [{ type: 'a--b', label: 'A' }] })
  await expect(generate(['/'])).rejects.toThrow('a--b')
  expect(readdirSync(join(dir, 'dist'))).toEqual([])
})
