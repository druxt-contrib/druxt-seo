const { absoluteUrl, pageUrl } = require('../src/lib/urls')

test.each([
  ['https://a.test', '/', 'https://a.test/'],
  ['https://a.test', '', 'https://a.test/'],
  ['https://a.test', '/blog/', 'https://a.test/blog'],
  ['https://a.test/shop', '/blog/', 'https://a.test/shop/blog'],
  ['https://a.test/shop', '/', 'https://a.test/shop/'],
])('a page of %s at %s', (siteUrl, path, url) => {
  expect(pageUrl(siteUrl, path)).toBe(url)
})

test.each([
  ['/x.jpg', 'https://a.test/x.jpg'],
  ['x.jpg', 'https://a.test/x.jpg'],
  ['https://b.test/x.jpg', 'https://b.test/x.jpg'],
  ['//b.test/x.jpg', 'https://b.test/x.jpg'],
])('a file at %s', (url, absolute) => {
  expect(absoluteUrl('https://a.test', url)).toBe(absolute)
})
