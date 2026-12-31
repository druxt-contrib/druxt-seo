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
