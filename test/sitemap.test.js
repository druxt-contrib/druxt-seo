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
  expect(buildSitemap(options, ['/tea/', '/', "/joe's&co", '/tea']))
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
