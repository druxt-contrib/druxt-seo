/**
 * @jest-environment node
 */
const { escapeLine, toMarkdown } = require('../src/build/markdown')

const siteUrl = 'https://a.test'

test.each([
  ['a paragraph', '<p>Hot <strong>tea</strong>.</p>', 'Hot **tea**.'],
  ['a list', '<ul><li>One</li><li>Two</li></ul>', '- One\n- Two'],
  ['steps', '<ol><li>Boil</li><li>Pour</li></ol>', '1. Boil\n2. Pour'],
  [
    'a list in a list',
    '<ul><li>One<ul><li>Two</li></ul></li></ul>',
    '- One\n  - Two',
  ],
  ['a script', '<script>x()</script><style>p{}</style><p>Tea</p>', 'Tea'],
  ['a picture', '<p><img src="/a.jpg" alt="A pot">Tea</p>', 'Tea'],
  // As the shop's posts have at the end of a paragraph.
  ['a hard space', '<p>Tea.&nbsp;</p><p>Oil&nbsp;now</p>', 'Tea.\n\nOil now'],
  ['text about a tag', '<p>Use &lt;b&gt;</p>', 'Use \\<b>'],
  ['a heading on two lines', '<h2>Hot<br>tea</h2>', '## Hot tea'],
  ['nothing', undefined, ''],
])('writes %s', (_, html, markdown) => {
  expect(toMarkdown(html, { siteUrl })).toBe(markdown)
})

test('puts headings under the one above the text, to six at most', () => {
  const html = '<h2>Tea</h2><p>Hot.</p><h5>Cup</h5>'
  expect(toMarkdown(html, { siteUrl, headingOffset: 2 })).toBe(
    '#### Tea\n\nHot.\n\n###### Cup'
  )
  expect(toMarkdown(html, { siteUrl })).toContain('## Tea')
})

test.each([
  ['/tea', '[x](https://a.test/tea)'],
  ['/tea?a=1&amp;b=2', '[x](https://a.test/tea?a=1&b=2)'],
  ['https://b.test/', '[x](https://b.test/)'],
  ['//b.test/a', '[x](https://b.test/a)'],
  ['/a (1).pdf', '[x](https://a.test/a%20%281%29.pdf)'],
  ['mailto:a@a.test', '[x](mailto:a@a.test)'],
  ['#top', 'x'],
  ['javascript:x()', 'x'],
  ['java&#10;script:x()', 'x'],
  ['data:text/html,x', 'x'],
  ['https://', 'x'],
])('a link to %s', (href, markdown) => {
  expect(toMarkdown(`<p><a href="${href}">x</a></p>`, { siteUrl })).toBe(
    markdown
  )
})

test('a link of a site in a folder stays in it', () => {
  const html = '<p><a href="/tea">x</a></p>'
  expect(toMarkdown(html, { siteUrl: 'https://a.test/shop' })).toBe(
    '[x](https://a.test/shop/tea)'
  )
})

test('a link with no text is left out', () => {
  expect(toMarkdown('<p>a<a href="/tea"> </a>b</p>', { siteUrl })).toBe('a b')
})

test('text is not read as Markdown', () => {
  expect(escapeLine('Tea [hot] *now* <b>')).toBe(
    'Tea \\[hot\\] \\*now\\* \\<b>'
  )
})

describe('Markdown from a site', () => {
  const { siteMarkdown } = require('../src/build/markdown')
  const md = (text) =>
    siteMarkdown(text, { siteUrl: 'https://a.test/shop', headingOffset: 2 })

  test('has full addresses, for links and pictures', () => {
    expect(md('[a](/tea) ![b](/b.png "B") [c](<//c.test/c>) [d](#d)')).toBe(
      '[a](https://a.test/shop/tea) ![b](https://a.test/shop/b.png "B") [c](<//c.test/c>) [d](#d)'
    )
    expect(md('[a]: /tea')).toBe('[a]: https://a.test/shop/tea')
  })

  test('has its headings under the title of the page', () => {
    expect(md('# One\n\n## Two\n\n##### Five\n\n#hash')).toBe(
      '### One\n\n#### Two\n\n###### Five\n\n#hash'
    )
    expect(md('  # Tea\n\n    # code')).toBe('  ### Tea\n\n    # code')
  })

  test('keeps code as it was typed', () => {
    const code = '```sh\n# not a heading\n[a](/tea)\n```'
    const nested = '````md\n```\n# x\n```\n# y\n````'
    const tilde = '~~~\n# x\n```\n~~~'
    for (const each of [code, nested, tilde]) expect(md(each)).toBe(each)
    expect(md(`${code}\n\n# After`)).toBe(`${code}\n\n### After`)
    expect(md('Use `[a](/tea)` here')).toBe('Use `[a](/tea)` here')
  })

  test('keeps code that is marked by its indent', () => {
    const code = '    # x\n    [a](/tea)\n\n    [b](/b)'
    expect(md(code)).toBe(code)
    expect(md(`\n\n${code}\n`)).toBe(code)
    expect(md(`Text\n\n\t[a](/tea)`)).toBe('Text\n\n\t[a](/tea)')
  })

  test('opens no fence in code that is marked by its indent', () => {
    const full = '[a](https://a.test/shop/tea)'
    const code = '    ```js'
    expect(md(`${code}\n\n[a](/tea)`)).toBe(`${code}\n\n${full}`)
    const inList = '- One\n\n    ```\n    [a](/tea)\n    ```'
    expect(md(inList)).toBe(inList)
  })

  test('has full addresses in lists and wrapped lines, which are indented too', () => {
    const full = '[a](https://a.test/shop/tea)'
    expect(md('- One\n\n    [a](/tea)')).toBe(`- One\n\n    ${full}`)
    expect(md('Text\n    [a](/tea)')).toBe(`Text\n    ${full}`)
  })

  test('closes code that was left open, which would take in the next page', () => {
    expect(md('Text\n\n````js\nlet a')).toBe('Text\n\n````js\nlet a\n````')
  })
})
