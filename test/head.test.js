const { buildHead, createSeo } = require('../src/lib/head')
const { resolveOptions } = require('../src/options')

const options = resolveOptions({
  siteUrl: 'https://a.test',
  name: 'Shop',
  title: 'Tea by post',
  description: 'All the tea.',
  card: '/og/site.png',
})
const bare = resolveOptions({ siteUrl: 'https://a.test', name: 'Shop' })
const entry = (head, hid) => head.meta.find((meta) => meta.hid === hid)
const meta = (head, hid) => (entry(head, hid) || {}).content

describe('a page with details of its own', () => {
  const head = buildHead(options, {
    path: '/blog/tea/',
    title: 'Tea',
    description: 'Hot.',
    image: '/tea.jpg',
    type: 'article',
  })

  test('has its title, with the name of the site on a share card', () => {
    expect(head.title).toBe('Tea')
    expect(meta(head, 'og:title')).toBe('Tea · Shop')
    expect(meta(head, 'twitter:title')).toBe('Tea · Shop')
    expect(meta(head, 'og:site_name')).toBe('Shop')
  })

  test('has its description, picture and type', () => {
    expect(meta(head, 'description')).toBe('Hot.')
    expect(meta(head, 'og:description')).toBe('Hot.')
    expect(meta(head, 'og:image')).toBe('https://a.test/tea.jpg')
    expect(meta(head, 'twitter:card')).toBe('summary_large_image')
    expect(meta(head, 'og:type')).toBe('article')
  })

  test('names one address', () => {
    expect(meta(head, 'og:url')).toBe('https://a.test/blog/tea')
    expect(head.link).toEqual([
      { hid: 'canonical', rel: 'canonical', href: 'https://a.test/blog/tea' },
    ])
  })

  test("drops the size of the site's card, which its picture does not have", () => {
    expect(entry(head, 'og:image:width').skip).toBe(true)
    expect(entry(head, 'og:image:height').skip).toBe(true)
  })
})

test('a page with none has those of the site', () => {
  const head = buildHead(options, { path: '/' })
  expect(head.title).toBe('Tea by post')
  expect(meta(head, 'og:title')).toBe('Tea by post · Shop')
  expect(meta(head, 'description')).toBe('All the tea.')
  expect(meta(head, 'og:type')).toBe('website')
  expect(meta(head, 'og:image')).toBe('https://a.test/og/site.png')
  expect(entry(head, 'og:image:width')).toEqual({
    hid: 'og:image:width',
    property: 'og:image:width',
    content: '1200',
    skip: false,
  })
  expect(entry(head, 'robots')).toBeUndefined()
  expect(entry(head, 'twitter:site')).toBeUndefined()
})

test("a page has the site's words in its own language", () => {
  const both = {
    ...options,
    title: { en: 'Tea by post', es: 'Té por correo' },
    description: { en: 'All the tea.', es: 'Todo el té.' },
  }
  const words = (path) => {
    const head = buildHead(both, { path })
    return [head.title, meta(head, 'og:description')]
  }
  expect(words('/es')).toEqual(['Té por correo', 'Todo el té.'])
  expect(words('/es/te')).toEqual(['Té por correo', 'Todo el té.'])
  expect(words('/en/tea')).toEqual(['Tea by post', 'All the tea.'])
  // The first language, for a path with no language or another one.
  expect(words('/')).toEqual(['Tea by post', 'All the tea.'])
  expect(words('/essays')).toEqual(['Tea by post', 'All the tea.'])
})

test('a title that has the name of the site is shared as it is', () => {
  const share = (title) =>
    meta(buildHead(options, { path: '/', title }), 'og:title')
  expect(share('Shop, tea by post')).toBe('Shop, tea by post')
  expect(share('Shop')).toBe('Shop')
  expect(share('Shopping')).toBe('Shopping · Shop')
})

test('nothing is written empty', () => {
  const head = buildHead(bare, { path: '/' })
  expect(meta(head, 'og:title')).toBe('Shop')
  expect(meta(head, 'twitter:card')).toBe('summary')
  expect(head.meta.filter(({ content }) => !content)).toEqual([])
  expect(entry(head, 'og:image')).toBeUndefined()
  expect(entry(head, 'description')).toBeUndefined()
})

test('a page can stay out of search, and a site can name its account', () => {
  const head = buildHead(
    { ...options, twitter: '@shop' },
    { path: '/cart', robots: 'noindex' }
  )
  expect(entry(head, 'robots')).toEqual({
    hid: 'robots',
    name: 'robots',
    content: 'noindex',
  })
  expect(meta(head, 'twitter:site')).toBe('@shop')
})

test('structured data cannot end its script', () => {
  const graph = { name: '</script><b>Salt & pepper' }
  const head = buildHead(options, { path: '/', graphs: [graph] })
  const [{ hid, type, innerHTML }] = head.script
  expect(type).toBe('application/ld+json')
  expect(innerHTML).not.toContain('<')
  expect(JSON.parse(innerHTML)).toEqual(graph)
  expect(head.__dangerouslyDisableSanitizersByTagID).toEqual({
    [hid]: ['innerHTML'],
  })
})

test('structured data of each type has a tag of its own', () => {
  const tags = (graphs) =>
    buildHead(options, { path: '/', graphs }).script.map(({ hid }) => hid)
  // A page's product joins the layout's company, and replaces a product.
  expect(tags([{ '@type': 'Organization' }, { '@type': 'WebSite' }])).toEqual([
    'druxt-seo-Organization',
    'druxt-seo-WebSite',
  ])
  expect(
    tags([
      { '@type': 'Event' },
      { '@type': 'Event' },
      { '@type': ['Product', 'Book'] },
      { '@graph': [] },
    ])
  ).toEqual([
    'druxt-seo-Event',
    'druxt-seo-Event-1',
    'druxt-seo-Product-Book',
    'druxt-seo-graph',
  ])
})

test("$druxtSeo.describe makes a description of Drupal's HTML", () => {
  const { describe: summary } = createSeo(options, { app: { router: {} } })
  expect(summary('<p>Hot &amp; dry.</p>')).toBe('Hot & dry.')
  expect(summary(`<p>${'word '.repeat(60)}</p>`)).toMatch(/^.{100,160}…$/)
  expect(summary(null)).toBe('')
})

test('$druxtSeo.text gives all the words of HTML', () => {
  const { text } = createSeo(options, {})
  const long = 'Pour the water. '.repeat(30).trim()
  expect(text(`<ol><li>Warm the pot.</li><li>${long}</li></ol>`)).toBe(
    `Warm the pot. ${long}`
  )
  expect(text(null)).toBe('')
})

describe('$druxtSeo.head', () => {
  const canonical = (head) => head.link[0].href

  test('takes the page from the current route, which Vue follows', () => {
    const router = { app: { $route: { path: '/tea' } } }
    const seo = createSeo(options, { app: { router }, route: { path: '/' } })
    expect(canonical(seo.head())).toBe('https://a.test/tea')
    router.app.$route = { path: '/oil' }
    expect(canonical(seo.head({ title: 'Oil' }))).toBe('https://a.test/oil')
  })

  test('has the route before the app is made', () => {
    const seo = createSeo(options, {
      app: { router: {} },
      route: { path: '/tea' },
    })
    expect(canonical(seo.head())).toBe('https://a.test/tea')
  })

  test('takes another path', () => {
    const seo = createSeo(options, {
      app: { router: {} },
      route: { path: '/tea' },
    })
    expect(canonical(seo.head({ path: '/' }))).toBe('https://a.test/')
  })
})
