const { resolveOptions } = require('../src/options')

const required = { siteUrl: 'https://a.test', name: 'Shop' }

test.each([
  ['no options at all', undefined, 'druxt.seo.siteUrl'],
  ['no address', { name: 'Shop' }, 'druxt.seo.siteUrl'],
  ['no name', { siteUrl: 'https://a.test' }, 'druxt.seo.name'],
  [
    'a path for an address',
    { siteUrl: '/shop', name: 'Shop' },
    'druxt.seo.siteUrl',
  ],
  [
    'a list entry with no type',
    { ...required, content: [{ label: 'Blog' }] },
    'druxt.seo.content',
  ],
  [
    'a list entry with no label',
    { ...required, content: [{ type: 'node--page' }] },
    'druxt.seo.content',
  ],
  [
    'a section with no path',
    { ...required, sections: [{ label: 'Guide' }] },
    'druxt.seo.sections',
  ],
  [
    'documents that are not made by a function',
    { ...required, documents: [] },
    'druxt.seo.documents',
  ],
  [
    'a share title with no place for the title',
    { ...required, shareTitle: 'Shop' },
    'druxt.seo.shareTitle',
  ],
])('stops the build for %s', (_, options, message) => {
  expect(() => resolveOptions(options)).toThrow(message)
})

test('fills in what a site leaves out', () => {
  expect(
    resolveOptions({ siteUrl: 'https://a.test/shop/', name: 'Shop' })
  ).toEqual({
    siteUrl: 'https://a.test/shop',
    name: 'Shop',
    title: 'Shop',
    description: '',
    shareTitle: '',
    card: '',
    cards: null,
    twitter: '',
    sections: [],
    languages: [],
    content: [],
    documents: null,
    llms: { intro: '', links: [], query: '', fullQuery: '' },
    sitemap: { exclude: [], paths: [] },
    robots: { disallow: [] },
    maxAge: 300,
  })
})

test('keeps what a site gives', () => {
  const content = [{ type: 'node--article', label: 'Blog' }]
  const options = resolveOptions({
    ...required,
    title: 'Tea by post',
    content,
    llms: { intro: 'Hello.' },
  })
  expect(options.title).toBe('Tea by post')
  expect(options.content).toEqual(content)
  expect(options.llms).toMatchObject({ intro: 'Hello.', links: [] })
})

test('takes the marks of a link as an object or as text', () => {
  const query = { utm_source: 'llms-txt', utm_medium: 'ai' }
  const { llms } = resolveOptions({
    ...required,
    llms: { query, fullQuery: '?utm_source=full' },
  })
  expect(llms.query).toBe('utm_source=llms-txt&utm_medium=ai')
  expect(llms.fullQuery).toBe('utm_source=full')
})

test('keeps files for as long as a site says, and not at all for none', () => {
  expect(resolveOptions({ ...required, maxAge: 0 }).maxAge).toBe(0)
})

test('draws cards with the defaults for a site that only asks for them', () => {
  expect(resolveOptions({ ...required, cards: true }).cards).toEqual({})
  expect(resolveOptions({ ...required, cards: false }).cards).toBeNull()
  const cards = { logo: 'static/logo.svg' }
  expect(resolveOptions({ ...required, cards }).cards).toEqual(cards)
})
