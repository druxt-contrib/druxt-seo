const { plainText, shortDescription } = require('../src/lib/text')

test.each([
  ['<p>Salt &amp; pepper</p><p>Oil</p>', 'Salt & pepper Oil'],
  ['5 &lt; 6', '5 < 6'],
  ['write &amp;lt;b&amp;gt;', 'write &lt;b&gt;'],
  ['caf&#233; &#x2019;s&nbsp;tea', 'café ’s tea'],
  ['<style>p { color: red }</style><p>Tea</p><script>x()</script>', 'Tea'],
  ['Tea<!-- a > b -->time', 'Tea time'],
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
