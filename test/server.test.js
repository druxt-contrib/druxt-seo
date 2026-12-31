/**
 * @jest-environment node
 */
const { createServer } = require('http')
const { createFiles } = require('../src/server')
const startDrupal = require('./drupal')

const get = (port, path) =>
  new Promise((resolve, reject) =>
    require('http')
      .get({ host: '127.0.0.1', port, path, agent: false }, (response) => {
        const chunks = []
        response.on('data', (chunk) => chunks.push(chunk))
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            body: Buffer.concat(chunks).toString('latin1'),
          })
        )
      })
      .on('error', reject)
  )

test("a site's own server has the files and the cards", async () => {
  const drupal = await startDrupal({
    'node--article': [
      { id: 'a', attributes: { title: 'Tea', path: { alias: '/tea' } } },
    ],
  })
  const seo = {
    siteUrl: 'https://a.test',
    name: 'Shop',
    content: [{ type: 'node--article', label: 'Blog' }],
    cards: true,
  }
  const image = 'https://a.test/og/tea.png?v=1'
  const files = createFiles(seo, {
    baseUrl: drupal.baseUrl,
    render: async (path, { druxtSeoCard } = {}) =>
      druxtSeoCard
        ? '<div id="druxt-seo-card"><p>Tea</p></div>'
        : `<meta property="og:image" content="${image}">`,
  })
  const server = createServer((request, response) =>
    files.handle(request, response, () => {
      response.statusCode = 404
      response.end()
    })
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()

  expect(await files.documents()).toMatchObject([{ path: '/tea' }])
  expect(await files.build('llms.txt')).toContain('[Tea]')
  expect((await get(port, '/sitemap.xml')).body).toContain('/tea</loc>')
  expect((await get(port, '/og/tea.png?v=1')).body).toContain('PNG')
  expect((await get(port, '/tea')).status).toBe(404)

  files.close()
  await new Promise((resolve) => server.close(resolve))
  await drupal.close()
})

test('a site with no Drupal content needs no Drupal', async () => {
  const files = createFiles({
    siteUrl: 'https://a.test',
    name: 'Shop',
    documents: () => [{ path: '/tea', title: 'Tea' }],
  })
  expect(await files.build('sitemap.xml')).toContain('https://a.test/tea')
  files.close()
})

test('a card gets the plain facts of its document', async () => {
  const seen = []
  const files = createFiles(
    { siteUrl: 'https://a.test', name: 'Shop', cards: true },
    {
      render: async (path, context) => {
        seen.push(context.druxtSeoCard)
        return path && '<div id="druxt-seo-card"><p>Tea</p></div>'
      },
    }
  )
  const document = {
    price: 4,
    changed: new Date(0),
    html: '<p>Long</p>',
    markdown: 'Long',
    make: () => {},
  }
  await files.draw({ path: '/tea', title: 'Tea', address: '/og', document })
  // The page of a card is written with its data in it.
  expect(seen[0].page).toEqual({
    path: '/tea',
    title: 'Tea',
    document: { price: 4, changed: '1970-01-01T00:00:00.000Z' },
  })
  files.close()
})

test('a card needs the module in the site that renders it', async () => {
  const files = createFiles(
    { siteUrl: 'https://a.test', name: 'Shop', cards: true },
    { render: async () => undefined }
  )
  await expect(files.draw({ path: '/tea' })).rejects.toThrow('no card')
  files.close()
})
