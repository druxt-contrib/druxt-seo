const { buildRobots, buildSitemap, isListed } = require('../src/build/sitemap')
const { resolveOptions } = require('../src/options')

const options = resolveOptions({
  siteUrl: 'https://a.test',
  name: 'Shop',
  sitemap: { exclude: ['/user', /^\/tags\//] },
  robots: { disallow: ['/jsonapi/'] },
})
const canonical = (href) =>
  `<link data-hid="canonical" rel="canonical" href="${href}">`
const page = (route, head = canonical(`https://a.test${route}`)) => ({
  route,
  html: `<html><head><title>Tea</title>${head}</head><body></body></html>`,
})

describe('a page is in the sitemap', () => {
  test.each([
    ['with its own address', page('/tea')],
    [
      'with a slash at the end of its route',
      page('/tea/', canonical('https://a.test/tea')),
    ],
    ['with accents', page('/té', canonical('https://a.test/t%C3%A9'))],
    [
      'with tags without quotes',
      page('/tea', '<link href=https://a.test/tea rel=canonical>'),
    ],
    [
      'with an escaped address',
      page('/a&b', canonical('https://a.test/a&amp;b')),
    ],
    ['next to an excluded one', page('/users')],
    [
      'that writes about tags',
      page(
        '/tea',
        `<meta name="description" content="Add <meta name='robots' content='noindex'> and <link rel='canonical' href='/x'>">` +
          canonical('https://a.test/tea')
      ),
    ],
    [
      'that asks to be indexed',
      page(
        '/tea',
        canonical('https://a.test/tea') + '<meta name="robots" content="index">'
      ),
    ],
  ])('%s', (_, each) => {
    expect(isListed(each, options)).toBe(true)
  })
})

describe('a page is not in the sitemap', () => {
  test.each([
    ['that failed', { ...page('/tea'), errors: [{ type: 'handled' }] }],
    [
      'that asks not to be indexed',
      page(
        '/tea',
        canonical('https://a.test/tea') +
          '<meta content="NOINDEX, follow" name="robots">'
      ),
    ],
    [
      'that asks for nothing at all',
      page(
        '/tea',
        canonical('https://a.test/tea') + '<meta name="robots" content="none">'
      ),
    ],
    [
      'with the address of another',
      page('/node/1', canonical('https://a.test/tea')),
    ],
    ['with no address', page('/tea', '')],
    [
      'with an address only in its text',
      {
        route: '/tea',
        html: `<head></head>${canonical('https://a.test/tea')}`,
      },
    ],
    ['that is excluded', page('/user')],
    ['under an excluded one', page('/user/1')],
    ['that a pattern excludes', page('/tags/tea')],
  ])('%s', (_, each) => {
    expect(isListed(each, options)).toBe(false)
  })
})

test('the sitemap has each address once, in order', () => {
  const pages = ['/tea/', '/', "/joe's&co", '/tea'].map((path) => ({ path }))
  expect(buildSitemap(options, pages))
    .toBe(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://a.test/</loc></url>
  <url><loc>https://a.test/joe&apos;s%26co</loc></url>
  <url><loc>https://a.test/tea</loc></url>
</urlset>
`)
})

test('robots.txt names the sitemap and what to stay out of', () => {
  expect(buildRobots(options)).toBe(`User-agent: *
Allow: /
Disallow: /jsonapi/

Sitemap: https://a.test/sitemap.xml
`)
})

test('the home page can be left out without the rest', () => {
  const only = { ...options, sitemap: { exclude: ['/'] } }
  const at = (route) => page(route, canonical(`https://a.test${route}`))
  expect(isListed(at('/'), only)).toBe(false)
  expect(isListed(at('/tea'), only)).toBe(true)
})

test('a page has the day it changed, where that is known', () => {
  const pages = [
    { path: '/a', changed: '2026-12-22T09:55:47+11:00' },
    { path: '/b', changed: 'yesterday' },
    { path: '/c' },
    // A page can be listed again by something that knows its date.
    { path: '/c', changed: '2026-12-01T00:00:00Z' },
  ]
  expect(buildSitemap(options, pages).match(/<url>.*<\/url>/g)).toEqual([
    '<url><loc>https://a.test/a</loc><lastmod>2026-12-21</lastmod></url>',
    '<url><loc>https://a.test/b</loc></url>',
    '<url><loc>https://a.test/c</loc><lastmod>2026-12-01</lastmod></url>',
  ])
})

describe('the pages of a running site', () => {
  const { listPages } = require('../src/build/sitemap')
  const list = (site, seo) =>
    listPages(
      { ...options, sitemap: { exclude: [], paths: [], ...seo } },
      site
    ).map(({ path }) => path)
  const site = {
    homes: ['/en', '/es'],
    documents: [{ path: '/tea' }, { path: '/draft', sitemap: false }],
  }

  test('are its home pages, its content and what it lists', () => {
    expect(list(site, { paths: ['/shops'] })).toEqual([
      '/en',
      '/es',
      '/tea',
      '/shops',
    ])
  })

  test('are without what it leaves out', () => {
    expect(list(site, { exclude: ['/es', /^\/t/] })).toEqual(['/en'])
  })

  test('are without a home page that its document leaves out', () => {
    const documents = [{ path: '/es', sitemap: false }]
    expect(list({ ...site, documents })).toEqual(['/en'])
  })

  test('are without what asks to stay out of search', () => {
    const documents = [
      { path: '/es', robots: 'noindex' },
      { path: '/tea', robots: 'noindex, follow' },
      { path: '/cups', robots: 'index, follow' },
    ]
    expect(list({ ...site, documents })).toEqual(['/en', '/cups'])
  })

  test('are left out by an address in either spelling', () => {
    const documents = [{ path: '/t%C3%A9' }, { path: '/café/a' }]
    const exclude = ['/té', '/caf%C3%A9']
    expect(list({ homes: [], documents }, { exclude })).toEqual([])
  })
})

test('a pattern with a memory leaves out every page it fits', () => {
  const memory = {
    ...options,
    sitemap: { exclude: [/^\/tags/g] },
  }
  for (const route of ['/tags/a', '/tags/b', '/tags/c']) {
    expect(isListed(page(route), memory)).toBe(false)
  }
})

test('reads a head as Nuxt minifies it', () => {
  const { cardOf } = require('../src/build/cards')
  const html =
    `<meta property="og:title" content='Tea > coffee "x"'>` +
    '<meta property="og:description" content="File > Save">' +
    '<meta property=og:image content=https://a.test/og/t%C3%A9/x.png?v=1>'
  const sections = [{ path: '/té', label: 'Té' }]
  expect(cardOf(html, { ...options, sections })).toMatchObject({
    title: 'Tea > coffee "x"',
    description: 'File > Save',
    label: 'Té',
  })
})

test('reads only the tags that count, as a browser does', () => {
  const head =
    '<!-- <meta name="robots" content="noindex"> -->' +
    '<script>"<meta name=robots content=noindex>"</script>' +
    canonical('https&#58;//a.test/tea')
  expect(isListed(page('/tea', head), options)).toBe(true)
  const hidden = `${canonical('https://a.test/tea')}<meta name="robots" content="&#110;one">`
  expect(isListed(page('/tea', hidden), options)).toBe(false)
})
