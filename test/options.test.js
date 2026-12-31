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
    card: '',
    twitter: '',
    languages: [],
    content: [],
    llms: { intro: '', links: [] },
    sitemap: { exclude: [] },
    robots: { disallow: [] },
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
  expect(options.llms).toEqual({ intro: 'Hello.', links: [] })
})
