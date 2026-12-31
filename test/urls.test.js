const { absoluteUrl, pageUrl } = require('../src/lib/urls')

test.each([
  ['https://a.test', '/', 'https://a.test/'],
  ['https://a.test', '', 'https://a.test/'],
  ['https://a.test', '/blog/', 'https://a.test/blog'],
  ['https://a.test/shop', '/blog/', 'https://a.test/shop/blog'],
  ['https://a.test/shop', '/', 'https://a.test/shop/'],
  // One spelling, whichever one Drupal or the browser gives.
  ['https://a.test', '/té verde', 'https://a.test/t%C3%A9%20verde'],
  ['https://a.test', '/t%C3%A9%20verde', 'https://a.test/t%C3%A9%20verde'],
  ['https://a.test', '/rock&roll', 'https://a.test/rock%26roll'],
  ['https://a.test', '/rock%26roll', 'https://a.test/rock%26roll'],
  ['https://a.test', '/c++,%2Fa?', 'https://a.test/c%2B%2B%2C%2Fa%3F'],
  ['https://a.test', '/100%', 'https://a.test/100%25'],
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
