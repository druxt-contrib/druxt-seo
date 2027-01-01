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

describe('a share title', () => {
  const title = (seo, page) =>
    meta(
      buildHead(
        resolveOptions({ siteUrl: 'https://a.test', name: 'Shop', ...seo }),
        { path: '/', ...page }
      ),
      'og:title'
    )

  test('names the site in its own way', () => {
    const seo = { shareTitle: '%s - The Shop' }
    expect(title(seo, { title: 'Tea' })).toBe('Tea - The Shop')
    // Not a pattern: what is in a title is only text.
    expect(title(seo, { title: "$& $' 100%" })).toBe("$& $' 100% - The Shop")
  })

  test('is what the page says it is', () => {
    expect(title({}, { title: 'Tea', shareTitle: 'Only tea' })).toBe('Only tea')
  })
})

describe('a section of a site', () => {
  const sections = [
    { path: '/api/*/components', label: 'Components', description: 'Parts.' },
    { path: '/api', label: 'API', description: 'Reference.' },
    { path: '/es/api', description: { es: 'Referencia.' } },
    { path: '/plain' },
  ]
  const site = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'Shop',
    description: 'All the tea.',
    sections,
  })
  const description = (path, page) =>
    meta(buildHead(site, { path, ...page }), 'description')

  test.each([
    ['/api', 'Reference.'],
    ['/api/', 'Reference.'],
    ['/api/menu/mixins', 'Reference.'],
    ['/api/menu/components/tree', 'Parts.'],
    ['/es/api/menu', 'Referencia.'],
    ['/apis', 'All the tea.'],
    ['/plain', 'All the tea.'],
    ['/', 'All the tea.'],
  ])('describes %s, which has no description', (path, expected) => {
    expect(description(path)).toBe(expected)
  })

  test('leaves a page its own description', () => {
    expect(description('/api', { description: 'Mine.' })).toBe('Mine.')
  })
})

describe('a picture', () => {
  const head = (image, seo = options) => buildHead(seo, { path: '/', image })

  test('can have a size and a text of its own', () => {
    const image = { url: '/a.png', width: 800, height: 400, alt: 'A teapot' }
    for (const seo of [options, bare]) {
      const own = head(image, seo)
      expect(meta(own, 'og:image')).toBe('https://a.test/a.png')
      expect(entry(own, 'og:image:width')).toMatchObject({
        content: '800',
        skip: false,
      })
      expect(entry(own, 'og:image:height').content).toBe('400')
      expect(meta(own, 'og:image:alt')).toBe('A teapot')
      expect(meta(own, 'twitter:image:alt')).toBe('A teapot')
    }
  })

  test('has no size where the site does not know it', () => {
    for (const seo of [options, bare]) {
      expect(entry(head('/a.png', seo), 'og:image:width').skip).toBe(true)
    }
  })

  test('without words of its own takes away those of the layout', () => {
    for (const name of ['og:image:alt', 'twitter:image:alt']) {
      expect(entry(head('/a.png'), name).skip).toBe(true)
      expect(entry(head({ url: '/a.png', alt: 'A' }), name).skip).toBe(false)
    }
  })

  test('that is not there leaves the card of the site, or nothing', () => {
    for (const none of [undefined, '', {}, { url: undefined }]) {
      expect(meta(head(none), 'og:image')).toBe('https://a.test/og/site.png')
      expect(entry(head(none, bare), 'og:image')).toBeUndefined()
      expect(entry(head(none, bare), 'og:image:width')).toBeUndefined()
    }
  })
})

describe('a card that is drawn', () => {
  const drawn = { ...options, cards: 'v1' }
  const address = (page, seo = drawn) =>
    meta(
      buildHead(seo, { path: '/blog/té', title: 'Tea', ...page }),
      'og:image'
    )

  test("has the page's own address, and the size of a card", () => {
    expect(address()).toMatch(
      /^https:\/\/a\.test\/og\/blog\/t%C3%A9\.png\?v=[\da-z]+$/
    )
    expect(address({ path: '/' })).toMatch(/\/og\/index\.png\?v=/)
    const head = buildHead({ ...bare, cards: 'v1' }, { path: '/' })
    expect(entry(head, 'og:image:width')).toMatchObject({
      content: '1200',
      skip: false,
    })
  })

  test('has another address when what it shows changes', () => {
    const others = [
      address({ title: 'Coffee' }),
      address({ description: 'New.' }),
      address({ card: ['2 kg'] }),
      address({}, { ...drawn, cards: 'v2' }),
      address({}, { ...drawn, sections: [{ path: '/blog', label: 'Blog' }] }),
    ]
    expect(new Set([address(), ...others]).size).toBe(6)
    expect(address()).toBe(address({ type: 'article' }))
  })

  test("gives way to the page's own picture", () => {
    expect(address({ image: '/tea.jpg' })).toBe('https://a.test/tea.jpg')
  })

  test("isn't drawn for a page that stays out of search", () => {
    expect(address({ robots: 'noindex' })).toBe('https://a.test/og/site.png')
  })
})
