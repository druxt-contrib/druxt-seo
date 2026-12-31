/**
 * @jest-environment node
 */
const { buildLlms, buildLlmsFull } = require('../src/build/llms')
const { resolveOptions } = require('../src/options')

const options = resolveOptions({
  siteUrl: 'https://a.test',
  name: 'Shop',
  description: 'All the tea.',
  languages: ['en', 'es'],
  llms: {
    intro: 'A shop on *Druxt*.',
    links: [
      {
        title: 'Druxt',
        url: 'https://druxtjs.org',
        description: 'The framework.',
      },
      { title: 'Catalogue', url: '/catalogue' },
    ],
  },
})
const tea = {
  path: '/blog/tea',
  label: 'Blog',
  langcode: 'en',
  title: 'Tea [hot]',
  description: 'Hot.',
  html: '<h2>Leaves</h2><p>Hot.</p>',
  lines: ['Price: $5', 'Size: *large*'],
}
const about = {
  ...tea,
  path: '/about us',
  label: 'Pages',
  title: 'About',
  description: '',
  html: '',
  lines: [],
}
const te = {
  ...about,
  path: '/es/te',
  label: 'Blog',
  langcode: 'es',
  title: 'Té',
  description: 'Caliente.',
}

test('llms.txt lists every page, with the site around it', () => {
  expect(buildLlms(options, [tea, about, te])).toBe(`# Shop

> All the tea.

A shop on *Druxt*.

## Blog

- [Tea \\[hot\\]](https://a.test/blog/tea): Hot.

## Pages

- [About](https://a.test/about%20us)

## Links

- [Druxt](https://druxtjs.org): The framework.
- [Catalogue](https://a.test/catalogue)

## Optional

- [Full text](https://a.test/llms-full.txt): Every page above, as one Markdown file.

In Spanish:

- [Té](https://a.test/es/te): Caliente.
`)
})

test('llms.txt has only what there is', () => {
  const bare = resolveOptions({ siteUrl: 'https://a.test', name: 'Shop' })
  expect(buildLlms(bare, [{ ...tea, langcode: undefined }])).toBe(`# Shop

## Blog

- [Tea \\[hot\\]](https://a.test/blog/tea): Hot.

## Optional

- [Full text](https://a.test/llms-full.txt): Every page above, as one Markdown file.
`)
})

test("both have the site's description in its first language", () => {
  const description = { en: 'All the tea.', es: 'Todo el té.' }
  for (const build of [buildLlms, buildLlmsFull]) {
    expect(build({ ...options, description }, [])).toContain('> All the tea.')
  }
})

test('a fact is one item, however an editor spaced it', () => {
  const lines = [' 80g  chocolate', 'Salt\nand pepper ', ' ', null]
  const document = { path: '/tea', title: 'Tea', lines, html: '<p>Mix.</p>' }
  expect(buildLlmsFull(options, [document])).toContain(
    '\n\n- 80g chocolate\n- Salt and pepper\n\nMix.'
  )
})

test('an address cannot end its link', () => {
  const [line] = buildLlms(options, [{ ...tea, path: '/tea_(hot)' }]).match(
    /^- .*$/m
  )
  expect(line).toContain('(https://a.test/tea_%28hot%29)')
})

test('llms-full.txt has the text of each page and its address', () => {
  expect(buildLlmsFull(options, [tea, te])).toBe(`# Shop: full text

> All the tea.

Each page starts after a horizontal rule, with its title and its address. Cite that address and not this file. The index is at https://a.test/llms.txt.

---

## Tea \\[hot\\]

Source: https://a.test/blog/tea

- Price: $5
- Size: \\*large\\*

#### Leaves

Hot.

---

## Té

Source: https://a.test/es/te

Caliente.
`)
})

describe('a site that marks its links', () => {
  const marked = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'Shop',
    llms: { query: { from: 'llms' }, fullQuery: 'from=full' },
  })
  const file = buildLlms(marked, [tea])
  const text = buildLlmsFull(marked, [tea])

  test('has the mark on each page, so that visits can be counted', () => {
    expect(file).toContain('(https://a.test/blog/tea?from=llms)')
    expect(text).toContain('Source: https://a.test/blog/tea?from=full')
  })

  test('has none on the files, which nobody visits', () => {
    expect(file).toContain('(https://a.test/llms-full.txt)')
    expect(text).toContain('https://a.test/llms.txt.')
  })
})

describe('a document', () => {
  const site = resolveOptions({ siteUrl: 'https://a.test', name: 'Shop' })
  const named = (title, more) => ({
    ...about,
    path: `/${title}`,
    title,
    ...more,
  })
  const documents = [
    named('both'),
    named('index', { llms: 'index' }),
    named('full', { llms: 'full' }),
    named('neither', { llms: false }),
    named('extra', { optional: true }),
  ]

  test('goes in the files that it says', () => {
    const titles = (text) =>
      ['both', 'index', 'full', 'neither', 'extra'].filter((title) =>
        text.includes(`https://a.test/${title}`)
      )
    expect(titles(buildLlms(site, documents))).toEqual([
      'both',
      'index',
      'extra',
    ])
    expect(titles(buildLlmsFull(site, documents))).toEqual([
      'both',
      'full',
      'extra',
    ])
  })

  test('can be one that a reader may skip', () => {
    const [main, optional] = buildLlms(site, documents).split('## Optional')
    expect(main).not.toContain('extra')
    expect(optional).toContain('- [extra](https://a.test/extra)')
  })

  test('can say when it was published', () => {
    const dated = named('dated', { published: '2026-12-22T09:55:47+11:00' })
    expect(buildLlmsFull(site, [dated])).toContain(
      'Source: https://a.test/dated\nPublished: 2026-12-22\n'
    )
  })

  test('can have Markdown of its own', () => {
    const own = named('own', { markdown: '# Tea\n\nSee [it](/tea).' })
    expect(buildLlmsFull(site, [own])).toContain(
      '\n\n### Tea\n\nSee [it](https://a.test/tea).\n'
    )
  })
})

test('a link that a reader may skip is with the optional ones', () => {
  const site = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'Shop',
    llms: { links: [{ title: 'Feed', url: '/blog.xml', optional: true }] },
  })
  const file = buildLlms(site, [])
  expect(file).not.toContain('## Links')
  expect(file.split('## Optional')[1]).toContain(
    '- [Feed](https://a.test/blog.xml)'
  )
})

test('leaves names and code as people write them', () => {
  const document = {
    path: '/a',
    label: 'Blog',
    title: 'After `nuxt dev_*` or a ` alone',
    description: 'Set NODE_OPTIONS, not _this_ or max_age.',
    lines: ['Uses `<slot>`'],
    markdown: 'Text.',
  }
  const site = resolveOptions({ siteUrl: 'https://a.test', name: 'A' })
  expect(buildLlms(site, [document])).toContain(
    '- [After `nuxt dev_*` or a \\` alone](https://a.test/a): Set NODE_OPTIONS, not \\_this\\_ or max_age.'
  )
  expect(buildLlmsFull(site, [document])).toContain('- Uses `<slot>`')
})

test("marks the site's own links as well, and no others", () => {
  const site = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'A',
    llms: {
      query: { from: 'llms' },
      links: [
        { title: 'Play', url: '/play' },
        { title: 'Find', url: '/find?a=b#c' },
        { title: 'Druxt', url: 'https://druxtjs.org' },
      ],
    },
  })
  const text = buildLlms(site, [])
  expect(text).toContain('(https://a.test/play?from=llms)')
  expect(text).toContain('(https://a.test/find?a=b&from=llms#c)')
  expect(text).toContain('(https://druxtjs.org)')
})

test('keeps what a site typed on one line', () => {
  const typed = { ...tea, title: 'Tea\nnow', description: 'One\n\n## Two' }
  const index = buildLlms(options, [{ ...typed, label: 'Our\nblog' }])
  expect(index).toContain('Tea now](https://a.test/blog/tea): One ## Two')
  expect(index).toContain('## Our blog\n')
  expect(buildLlmsFull(options, [typed])).toContain('## Tea now\n')
})

test('has the day of a date, as front matter gives one', () => {
  const published = new Date('2026-12-22T09:55:47Z')
  const text = buildLlmsFull(options, [
    { ...tea, published },
    { ...tea, published: new Date('never') },
  ])
  expect(text.match(/Published: .*/g)).toEqual(['Published: 2026-12-22'])
})

test('has a language by its code where it has no name', () => {
  const documents = [{ ...tea, langcode: 'es_MX' }]
  expect(buildLlms(options, documents)).toContain('In es_MX:')
})
