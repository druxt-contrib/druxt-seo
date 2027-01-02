/**
 * @jest-environment node
 */
const { readSite } = require('../src/build/content')
const druxt = require('../src/build/druxt')
const startDrupal = require('./drupal')

let drupal
let warnings
beforeEach(() => {
  warnings = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(async () => {
  warnings.mockRestore()
  await drupal.close()
})

const node = (id, attributes, type = 'node--article') => ({
  type,
  id: `uuid-${id}`,
  attributes: {
    drupal_internal__nid: id,
    title: `Post ${id}`,
    status: true,
    path: { alias: `/post-${id}` },
    ...attributes,
  },
})
const blog = { type: 'node--article', label: 'Blog' }
const readAll = (options) =>
  readSite({ client: druxt, baseUrl: drupal.baseUrl, content: [], ...options })
const read = async (options) => (await readAll(options)).documents
const lists = () =>
  drupal.requests.filter(({ url }) => /jsonapi\/./.test(url.pathname))

test("keeps the order of the options, then Drupal's own", async () => {
  drupal = await startDrupal(
    {
      'node--article': [node(3), node(1), node(2)],
      'node--page': [node(9, {}, 'node--page')],
    },
    { limit: 2 }
  )
  const documents = await read({
    content: [{ type: 'node--page', label: 'Pages' }, blog],
  })
  expect(documents.map(({ path }) => path)).toEqual([
    '/post-9',
    '/post-3',
    '/post-1',
    '/post-2',
  ])
  expect(documents[0]).toMatchObject({ type: 'node--page', label: 'Pages' })
})

test('asks for published nodes, sorted and with what they need', async () => {
  drupal = await startDrupal({ 'node--article': [], 'product--tea': [] })
  await read({
    content: [
      { ...blog, sort: '-created', include: ['field_image'] },
      { type: 'product--tea', label: 'Tea' },
    ],
  })
  const [posts, products] = lists().map(({ url }) => url.searchParams)
  expect(posts.get('filter[status]')).toBe('1')
  expect(posts.get('sort')).toBe('-created')
  expect(posts.get('include')).toBe('field_image')
  expect(products.get('filter[status]')).toBeNull()
})

test('leaves out what Drupal marks as unpublished', async () => {
  const tea = { type: 'product--tea', id: 'a', attributes: { status: false } }
  drupal = await startDrupal({ 'product--tea': [tea] })
  const content = [{ type: 'product--tea', label: 'Tea' }]
  expect(await read({ content })).toEqual([])
})

test('reads as a visitor who is not signed in', async () => {
  drupal = await startDrupal({ 'node--article': [node(1)] })
  await read({ content: [blog] })
  for (const { headers } of drupal.requests) {
    expect(headers).not.toHaveProperty('authorization')
    expect(headers).not.toHaveProperty('cookie')
  }
})

describe('a site in more than one language', () => {
  beforeEach(async () => {
    drupal = await startDrupal({
      'en:node--article': [node(1, { langcode: 'en' })],
      'es:node--article': [
        node(1, { langcode: 'es', title: 'Té', path: { alias: '/te' } }),
        // Drupal answers with the original where there is no translation.
        node(2, { langcode: 'en' }),
        node(3, { langcode: 'und' }),
      ],
      'node--article': [node(1, { langcode: 'en' })],
    })
  })
  const paths = (documents) =>
    documents.map(({ langcode, path }) => [langcode, path])

  test('reads each one, and drops a post in another', async () => {
    const documents = await read({ languages: ['en', 'es'], content: [blog] })
    expect(paths(documents)).toEqual([
      ['en', '/en/post-1'],
      ['es', '/es/te'],
      ['es', '/es/post-3'],
    ])
  })

  test("has Drupal's prefixes without being told", async () => {
    await drupal.close()
    // English has none, as when a second language is added to a new Drupal.
    drupal = await startDrupal(
      {
        'node--article': [node(1, { langcode: 'en' })],
        'es:node--article': [node(1, { langcode: 'es' })],
      },
      { languages: { en: '', es: 'es' } }
    )
    const documents = await read({
      languages: ['en', 'es'],
      content: [blog],
    })
    expect(paths(documents)).toEqual([
      ['en', '/post-1'],
      ['es', '/es/post-1'],
    ])
  })

  test("has the site's own prefixes", async () => {
    const documents = await read({
      languages: ['en', 'es'],
      prefixes: { en: '' },
      content: [blog],
    })
    expect(paths(documents)[0]).toEqual(['en', '/post-1'])
    expect(lists()[0].url.pathname).toBe('/jsonapi/node/article')
  })
})

describe('the text of a document', () => {
  const documentOf = async (attributes, text) => {
    drupal = await startDrupal({ 'node--article': [node(1, attributes)] })
    return (await read({ content: [{ ...blog, text }] }))[0]
  }

  test('is the body, described by its summary', async () => {
    const body = { processed: '<p>Hot.</p>', summary: 'All about <b>tea</b>' }
    expect(await documentOf({ body })).toMatchObject({
      title: 'Post 1',
      description: 'All about tea',
      html: '<p>Hot.</p>',
      lines: [],
    })
  })

  test('is described by its first paragraph without one', async () => {
    const processed = '<h2>Tea</h2><p>&nbsp;</p><p class="a">Hot &amp; dry.</p>'
    const document = await documentOf({ body: { processed, summary: '' } })
    expect(document.description).toBe('Hot & dry.')
  })

  test('is described by what there is without a paragraph', async () => {
    const document = await documentOf({ body: { processed: '<h2>Tea</h2>' } })
    expect(document.description).toBe('Tea')
  })

  test('joins the fields asked for, and reads plain ones as text', async () => {
    const document = await documentOf(
      {
        field_intro: 'Tea < coffee',
        field_steps: [
          { processed: '<p>Boil.</p>' },
          { processed: '<p>Pour.</p>' },
        ],
        field_none: null,
      },
      ['field_intro', 'field_none', 'field_steps']
    )
    expect(document.description).toBe('Tea < coffee')
    expect(document.html).toBe(
      '<p>Tea &lt; coffee</p>\n<p>Boil.</p>\n<p>Pour.</p>'
    )
  })
})

describe("a document with Drupal's Metatag", () => {
  const tag = (name, content) => ({
    tag: 'meta',
    attributes: { name, content },
  })
  const first = async (metatag, entry) => {
    const body = { summary: 'The summary.', processed: '<p>Text.</p>' }
    drupal = await startDrupal({
      'node--article': [node(1, { body, metatag })],
    })
    return (await read({ content: [{ ...blog, ...entry }] }))[0]
  }

  test('has its description, and the title of the post', async () => {
    const tags = [tag('title', 'Post 1 | Site'), tag('description', 'Own.')]
    expect(await first(tags)).toMatchObject({
      title: 'Post 1',
      description: 'Own.',
    })
  })

  test('keeps what it has where Metatag has nothing', async () => {
    const document = await first([])
    expect(document.description).toBe('The summary.')
    expect(document).not.toHaveProperty('robots')
  })

  test('gives way to what the site makes of it', async () => {
    const entry = { document: () => ({ description: 'Ours.' }) }
    const document = await first([tag('description', 'Own.')], entry)
    expect(document.description).toBe('Ours.')
  })

  test('says what it asks of search engines', async () => {
    expect((await first([tag('robots', 'noindex')])).robots).toBe('noindex')
  })
})

test('a node with no alias has its own path', async () => {
  drupal = await startDrupal({ 'node--article': [node(7, { path: {} })] })
  expect((await read({ content: [blog] }))[0].path).toBe('/node/7')
})

test('anything else with none is left out, with a warning', async () => {
  const tea = { type: 'product--tea', id: 'a', attributes: { title: 'Sencha' } }
  drupal = await startDrupal({ 'product--tea': [tea] })
  const content = [{ type: 'product--tea', label: 'Tea' }]
  expect(await read({ content })).toEqual([])
  expect(warnings).toHaveBeenCalledTimes(1)
  expect(warnings.mock.calls[0][0]).toMatch(/product--tea.*Sencha/)
})

test('a site adds to a document, or leaves it out', async () => {
  const brand = { type: 'taxonomy_term--brand', id: 'b' }
  drupal = await startDrupal(
    {
      'es:node--article': [
        node(1, { body: { processed: '<p>Hot.</p>' } }),
        node(2),
      ],
    },
    { included: [brand] }
  )
  const document = jest.fn(
    ({ attributes }, _, { description }) =>
      attributes.drupal_internal__nid === 1 && {
        path: '/tea',
        description: `$5. ${description}`,
        lines: ['Price: $5'],
      }
  )
  const documents = await read({
    languages: ['es'],
    content: [{ ...blog, document }],
  })
  expect(document).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'uuid-1' }),
    [brand],
    expect.objectContaining({ title: 'Post 1' })
  )
  expect(documents).toHaveLength(1)
  expect(documents[0]).toMatchObject({
    path: '/es/tea',
    title: 'Post 1',
    description: '$5. Hot.',
    lines: ['Price: $5'],
  })
  expect(warnings).not.toHaveBeenCalled()
})

describe('a document that lacks something', () => {
  const tea = { type: 'product--tea', label: 'Tea' }
  const one = async (attributes, document) => {
    const path = { alias: '/sencha' }
    drupal = await startDrupal({
      'product--tea': [
        { type: 'product--tea', id: 'a1', attributes: { path, ...attributes } },
      ],
    })
    return read({ content: [{ ...tea, ...(document ? { document } : {}) }] })
  }

  test('keeps what the module made where a site has no more to say', async () => {
    const [document] = await one({ title: 'Sencha' }, () => ({
      title: undefined,
      description: null,
      html: undefined,
      lines: null,
      path: undefined,
    }))
    expect(document).toMatchObject({
      title: 'Sencha',
      description: '',
      html: '',
      lines: [],
      path: '/sencha',
    })
  })

  test('has text for a number, and a list for one line', async () => {
    const [document] = await one({ title: 1984 }, () => ({
      description: 5,
      lines: 'Hot',
    }))
    expect(document).toMatchObject({
      title: '1984',
      description: '5',
      lines: ['Hot'],
    })
  })

  test('is left out without a title, with a warning that names it', async () => {
    expect(await one({ info: 'Sencha' })).toEqual([])
    expect(warnings).toHaveBeenCalledTimes(1)
    expect(warnings.mock.calls[0][0]).toMatch(/product--tea a1 has no title/)
  })
})

describe('the node that is the front page', () => {
  const home = { entity: { type: 'node', uuid: 'uuid-1' }, isHomePath: true }

  test('has the address of the home page, in each language', async () => {
    drupal = await startDrupal(
      { 'node--article': [node(1, { path: { alias: '/home' } }), node(2)] },
      { home }
    )
    const paths = async (options) =>
      (await read({ content: [blog], ...options })).map(({ path }) => path)
    expect(await paths()).toEqual(['/', '/post-2'])
    expect(await paths({ languages: ['es'] })).toEqual(['/es', '/es/post-2'])
  })

  test('keeps a path of its own from the site', async () => {
    drupal = await startDrupal({ 'node--article': [node(1)] }, { home })
    const content = [{ ...blog, document: () => ({ path: '/start' }) }]
    expect((await read({ content }))[0].path).toBe('/start')
  })
})

describe('stops, and names the type, when Drupal', () => {
  const isList = (url) => /jsonapi\/./.test(url.pathname)

  test('fails', async () => {
    const answer = (url, response) => {
      if (!isList(url)) return false
      response.writeHead(500)
      response.end()
      return true
    }
    drupal = await startDrupal({ 'node--article': [] }, { answer })
    await expect(read({ content: [blog] })).rejects.toThrow('node--article')
  })

  test('fails to say which node is the front page', async () => {
    const answer = (url, response) => {
      if (!url.pathname.endsWith('translate-path')) return false
      response.writeHead(503)
      response.end()
      return true
    }
    drupal = await startDrupal({ 'node--article': [node(1)] }, { answer })
    await expect(read({ content: [blog] })).rejects.toThrow('home page')
  })

  test('does not answer', async () => {
    drupal = await startDrupal({ 'node--article': [] }, { answer: isList })
    await expect(read({ content: [blog], timeout: 200 })).rejects.toThrow(
      'node--article'
    )
  })

  test('has no such type', async () => {
    drupal = await startDrupal({ 'node--page': [] })
    await expect(read({ content: [blog] })).rejects.toThrow('node--article')
  })
})

test('has the day that Drupal last changed an item', async () => {
  const changed = '2026-12-22T09:55:47+00:00'
  drupal = await startDrupal({ 'node--article': [node(1, { changed })] })
  expect(await read({ content: [blog] })).toMatchObject([{ changed }])
})

describe('the documents of a site', () => {
  test("are what it makes of Drupal's", async () => {
    drupal = await startDrupal({ 'node--article': [node(1), node(2)] })
    const documents = jest.fn(async ([first]) => [
      { path: '/guide/', title: 'Guide', markdown: '# Hi', label: 'Guide' },
      first,
    ])
    const found = await read({ content: [blog], documents })
    expect(documents.mock.calls[0][0]).toHaveLength(2)
    expect(found.map(({ path }) => path)).toEqual(['/guide/', '/post-1'])
    expect(found[0]).toEqual({
      path: '/guide/',
      title: 'Guide',
      description: '',
      label: 'Guide',
      lines: [],
      markdown: '# Hi',
    })
  })

  test('need no Drupal where the site has them all', async () => {
    drupal = await startDrupal({})
    const documents = () => [{ path: '/a', title: 'A' }]
    const site = await readAll({ documents })
    expect(site.homes).toEqual(['/'])
    expect(site.documents).toMatchObject([{ path: '/a', label: 'Pages' }])
    expect(drupal.requests).toEqual([])
  })

  test('are left out where they have no title or path, with a warning', async () => {
    drupal = await startDrupal({})
    const documents = () => [
      { path: '/a' },
      { title: 'B' },
      { title: 'C', path: 'https://c.test/' },
      { title: 'D', path: '/d' },
    ]
    expect(await read({ documents })).toMatchObject([{ title: 'D' }])
    expect(warnings).toHaveBeenCalledTimes(3)
    expect(warnings.mock.calls.join()).toContain('"C"')
  })
})

test('there is a home page for each language', async () => {
  drupal = await startDrupal(
    { 'node--article': [] },
    { languages: { en: '', es: 'es' } }
  )
  const { homes } = await readAll({ languages: ['en', 'es'] })
  expect(homes).toEqual(['/', '/es'])
})

test("does not guess a language's prefix while Drupal is away", async () => {
  let isAway = true
  drupal = await startDrupal(
    { 'node--article': [] },
    {
      languages: { en: '', es: 'es' },
      answer: (url, response) => {
        if (isAway) response.writeHead(503).end()
        return isAway
      },
    }
  )
  const languages = ['en', 'es']
  await expect(readAll({ languages })).rejects.toThrow('the languages')
  isAway = false
  expect((await readAll({ languages })).homes).toEqual(['/', '/es'])
})

test('has a label that is a year as text', async () => {
  drupal = await startDrupal({})
  const documents = () => [{ path: '/a', title: 'A', label: 2026 }]
  expect((await readAll({ documents })).documents[0].label).toBe('2026')
})
