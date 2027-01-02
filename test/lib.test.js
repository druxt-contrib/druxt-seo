const { plainText, shortDescription } = require('../src/lib/text')
const { absoluteUrl, cardPage, cardUrl, pageUrl } = require('../src/lib/urls')

test.each([
  ['<p>Salt &amp; pepper</p><p>Oil</p>', 'Salt & pepper Oil'],
  ['5 &lt; 6', '5 < 6'],
  ['write &amp;lt;b&amp;gt;', 'write &lt;b&gt;'],
  ['caf&#233; &#x2019;s&nbsp;tea', 'café ’s tea'],
  ['<style>p { color: red }</style><p>Tea</p><script>x()</script>', 'Tea'],
  ['Tea<!-- a > b -->time', 'Tea time'],
  ['<a title="a > b" data-x=\'>\'>Tea</a>', 'Tea'],
  ['Caf&eacute; &ndash; CAF&Eacute;&hellip;', 'Café – CAFÉ…'],
  ['&amp;eacute; &nothing;', '&eacute; &nothing;'],
  // What every object has is no entity, with a letter before it or without.
  [`&x${'constructor'};&constructor;`, `&x${'constructor'};&constructor;`],
  [undefined, ''],
])('the text of %s', (html, text) => {
  expect(plainText(html)).toBe(text)
})

test('a short description is left alone', () => {
  expect(shortDescription('Hot tea.')).toBe('Hot tea.')
})

test('a long one ends at a word', () => {
  expect(shortDescription('word '.repeat(60)).length).toBeLessThanOrEqual(161)
  expect(shortDescription('One, two', 5)).toBe('One…')
  expect(shortDescription('Unbroken', 4)).toBe('Unbr…')
})

test('a cut keeps a character of two halves whole', () => {
  expect(shortDescription('ab😀cd', 3)).toBe('ab…')
})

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

test('an address of many slashes takes no longer than its length', () => {
  const slashes = '/'.repeat(1e5)
  const start = Date.now()
  expect(pageUrl('https://a.test', `/tea${slashes}`)).toBe('https://a.test/tea')
  expect(pageUrl('https://a.test', slashes)).toBe('https://a.test/')
  pageUrl('https://a.test', `${slashes}tea`)
  expect(Date.now() - start).toBeLessThan(1000)
})

test('each page has a card of its own, and a card its page', () => {
  const paths = ['/', '/index', '/index-page', '/index/index', '/tea', '/en']
  const cards = paths.map((path) => cardUrl('', path, []).split('?')[0])
  expect(new Set(cards).size).toBe(paths.length)
  expect(cards.map(cardPage)).toEqual(paths)
  expect(cards[0]).toBe('/og/index.png')
})
