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

/** The module in a site, and what `nuxt generate` calls. */
const setUp = (options = seo, druxt = {}) => {
  const hooks = {}
  SeoModule.call({
    options: {
      build: {},
      buildDir: join(dir, '.nuxt'),
      srcDir: dir,
      dir: { static: 'static' },
      generate: { dir: join(dir, 'dist') },
      druxt: { baseUrl: drupal.baseUrl, seo: options, ...druxt },
    },
    nuxt: { hook: (name, fn) => (hooks[name] = fn) },
    addPlugin: () => {},
    extendRoutes: () => {},
  })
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
        html: empty.includes(route) ? '' : `<head>${link}</head>`,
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
