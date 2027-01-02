/**
 * @jest-environment node
 */
const { createServer } = require('http')
const { createFiles } = require('../src/build/serve')
const { cardUrl } = require('../src/lib/urls')
const { resolveOptions } = require('../src/options')

const siteUrl = 'https://a.test'
const document = {
  path: '/tea',
  title: 'Tea',
  description: 'Hot.',
  label: 'Blog',
  html: '<p>Hot.</p>',
  lines: [],
  changed: '2026-12-22T09:55:47Z',
}

let server
let log
let now
beforeEach(() => {
  now = jest.spyOn(Date, 'now').mockReturnValue(1e12)
  log = jest.fn()
})
afterEach(async () => {
  now.mockRestore()
  if (server) await new Promise((resolve) => server.close(resolve))
  server = undefined
})
const later = (seconds) => now.mockReturnValue(Date.now() + seconds * 1000)

/** A server with the files, and a site behind them. */
const start = async (seo, parts = {}) => {
  const read =
    parts.read || jest.fn(async () => ({ homes: ['/'], documents: [document] }))
  const files = createFiles({
    options: resolveOptions({
      siteUrl,
      name: 'Shop',
      content: [{ type: 'node--article', label: 'Blog' }],
      ...seo,
    }),
    log,
    ...parts,
    read,
  })
  server = createServer((request, response) =>
    files.handle(request, response, () => {
      response.statusCode = 404
      response.end('the site')
    })
  )
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const get = (path, method = 'GET') =>
    new Promise((resolve, reject) => {
      const request = require('http').request(
        base + path,
        { method, agent: false },
        (response) => {
          const chunks = []
          response.on('data', (chunk) => chunks.push(chunk))
          response.on('end', () =>
            resolve({
              status: response.statusCode,
              headers: response.headers,
              body: Buffer.concat(chunks).toString(),
            })
          )
        }
      )
      request.on('error', reject).end()
    })
  return { files, get, read }
}

test('serves the four files, from one read of the site', async () => {
  const { get, read } = await start()
  const [sitemap, robots, llms, full] = await Promise.all(
    ['/sitemap.xml', '/robots.txt', '/llms.txt?a=b', '/llms-full.txt'].map(
      (path) => get(path)
    )
  )
  expect(sitemap.headers).toMatchObject({
    'content-type': 'application/xml; charset=utf-8',
    'cache-control': 'public, max-age=300',
  })
  expect(sitemap.body).toContain(
    '<loc>https://a.test/tea</loc><lastmod>2026-12-22</lastmod>'
  )
  expect(robots.body).toContain('Sitemap: https://a.test/sitemap.xml')
  expect(llms.headers['content-type']).toBe('text/plain; charset=utf-8')
  expect(llms.body).toContain('- [Tea](https://a.test/tea): Hot.')
  expect(full.body).toContain('Source: https://a.test/tea')
  expect(read).toHaveBeenCalledTimes(1)
})

test('leaves every other request to the site', async () => {
  const { get } = await start()
  for (const each of [
    ['/tea'],
    ['/sitemap.xml/x'],
    ['/og/tea.png'],
    ['/llms.txt', 'POST'],
  ]) {
    expect((await get(...each)).body).toBe('the site')
  }
})

test('answers a HEAD request without the text', async () => {
  const { get } = await start()
  const { status, headers, body } = await get('/llms.txt', 'HEAD')
  expect(status).toBe(200)
  expect(Number(headers['content-length'])).toBeGreaterThan(50)
  expect(body).toBe('')
})

test('has no llms files for a site that lists no content', async () => {
  const { get } = await start({ content: [] })
  expect((await get('/llms.txt')).status).toBe(404)
  expect((await get('/sitemap.xml')).status).toBe(200)
})

test('reads the site again when its time is up', async () => {
  const { get, read } = await start({ maxAge: 60 })
  await get('/llms.txt')
  later(59)
  await get('/sitemap.xml')
  expect(read).toHaveBeenCalledTimes(1)
  later(2)
  await get('/llms.txt')
  expect(read).toHaveBeenCalledTimes(2)
})

test('keeps the last files while Drupal is away, and tries again', async () => {
  const { get, read } = await start()
  await get('/llms.txt')
  read.mockRejectedValueOnce(new Error('Drupal is away'))
  later(301)
  const { status, body } = await get('/llms.txt')
  expect(status).toBe(200)
  expect(body).toContain('Tea')
  expect(log.mock.calls.join()).toContain('Drupal is away')
  later(29)
  await get('/llms.txt')
  expect(read).toHaveBeenCalledTimes(2)
  later(2)
  await get('/llms.txt')
  expect(read).toHaveBeenCalledTimes(3)
})

test('asks to come back later when it has no files yet', async () => {
  const read = jest.fn(async () => {
    throw new Error('Drupal is away')
  })
  const { get } = await start({}, { read })
  const { status, headers, body } = await get('/sitemap.xml')
  expect(status).toBe(503)
  expect(headers['retry-after']).toBe('30')
  expect(body).not.toContain('Drupal is away')
  // It needs nothing from Drupal.
  expect((await get('/robots.txt')).status).toBe(200)
  // Drupal has the same rest as when there is an earlier copy.
  await get('/sitemap.xml')
  expect(read).toHaveBeenCalledTimes(1)
  later(31)
  await get('/sitemap.xml')
  expect(read).toHaveBeenCalledTimes(2)
})

test('leaves what the sitemap excludes out of the llms files', async () => {
  const { get } = await start({ sitemap: { exclude: ['/tea'] } })
  for (const name of ['/sitemap.xml', '/llms.txt', '/llms-full.txt']) {
    expect((await get(name)).body).not.toContain('https://a.test/tea')
  }
})

test('leaves what asks to stay out of search out of them too', async () => {
  const hidden = { ...document, robots: 'noindex' }
  const read = async () => ({ homes: ['/'], documents: [hidden] })
  const { get } = await start({}, { read })
  for (const name of ['/sitemap.xml', '/llms.txt', '/llms-full.txt']) {
    expect((await get(name)).body).not.toContain('https://a.test/tea')
  }
})

test('says why a file could not be made', async () => {
  const broken = { ...document, title: undefined }
  const read = async () => ({ homes: ['/'], documents: [broken] })
  const { get } = await start({}, { read })
  expect((await get('/llms.txt')).status).toBe(503)
  expect(log.mock.calls.join()).toContain('/llms.txt')
})

test('stops quietly when the answer has already gone out', async () => {
  const { files } = await start()
  const response = {
    headersSent: true,
    writeHead: () => {
      throw new Error('Already sent')
    },
    end: jest.fn(),
  }
  const request = { method: 'GET', url: '/llms.txt' }
  await expect(files.handle(request, response)).resolves.toBeUndefined()
})

test('gives the documents to the site as well', async () => {
  const { files, read } = await start()
  expect(await files.documents()).toEqual([document])
  await files.documents()
  expect(read).toHaveBeenCalledTimes(1)
})

describe('a share card', () => {
  const cards = true
  const address = cardUrl(siteUrl, '/tea', ['x'])
  const path = address.slice(siteUrl.length)
  const page = (image = address) =>
    `<head><meta property="og:image" content="${image}">` +
    '<meta property="og:title" content="Tea &amp; cake · Shop"></head>'
  const startCards = (parts) => {
    const render = jest.fn(async () => page())
    const draw = jest.fn(async () => Buffer.from('png'))
    return start({}, { render, draw, cards, ...parts }).then((site) => ({
      render,
      draw,
      ...site,
    }))
  }

  test('is drawn from the page it is for, once', async () => {
    const { get, render, draw } = await startCards()
    const [first] = await Promise.all([get(path), get(path)])
    expect(first).toMatchObject({ status: 200, body: 'png' })
    expect(first.headers).toMatchObject({
      'content-type': 'image/png',
      'cache-control': 'public, max-age=300',
    })
    await get(path)
    expect(render).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledWith('/tea')
    expect(draw).toHaveBeenCalledTimes(1)
    expect(draw.mock.calls[0][0]).toMatchObject({
      title: 'Tea & cake',
      path: '/tea',
      document: { label: 'Blog' },
    })
  })

  test('is asked for again, as its page can get a document later', async () => {
    const { get } = await startCards({ read: async () => ({ documents: [] }) })
    const { headers } = await get(path)
    expect(headers['cache-control']).toBe('public, max-age=300')
  })

  test('is drawn again when its page gets or loses a document', async () => {
    let documents = []
    const { get, draw } = await startCards({
      read: async () => ({ documents }),
    })
    await get(path)
    documents = [document]
    later(301)
    await get(path)
    expect(draw.mock.calls[1][0].document.title).toBe('Tea')
    documents = []
    later(602)
    await get(path)
    expect(draw).toHaveBeenCalledTimes(3)
    expect(draw.mock.calls[2][0].document).toBeUndefined()
  })

  test('is drawn again when its document has changed', async () => {
    let lines = ['$4']
    const read = async () => ({ documents: [{ ...document, lines }] })
    const { get, draw } = await startCards({ read })
    await get(path)
    lines = ['$5']
    later(301)
    await get(path)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(draw.mock.calls[1][0].document.lines).toEqual(['$5'])
    later(602)
    await get(path)
    expect(draw).toHaveBeenCalledTimes(2)
  })

  test('drawn while Drupal is away is drawn again once it is back', async () => {
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error('away'))
      .mockResolvedValue({ documents: [document] })
    const { get, draw } = await startCards({ read })
    const { status, headers } = await get(path)
    expect(status).toBe(200)
    expect(headers['cache-control']).toBe('public, max-age=300')
    later(301)
    await get(path)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(draw.mock.calls[1][0].document.title).toBe('Tea')
  })

  test('drawn while Drupal is away is kept if its page has no document', async () => {
    const read = jest
      .fn()
      .mockRejectedValueOnce(new Error('away'))
      .mockResolvedValue({ documents: [] })
    const { get, draw } = await startCards({ read })
    await get(path)
    later(301)
    await get(path)
    expect(draw).toHaveBeenCalledTimes(1)
  })

  test('at an old address is the one of today, for a short time', async () => {
    const { get, draw } = await startCards()
    for (const old of ['/og/tea.png?v=old', '/og/tea.png']) {
      const { status, headers } = await get(old)
      expect(status).toBe(200)
      expect(headers['cache-control']).toBe('public, max-age=300')
    }
    expect(draw).toHaveBeenCalledTimes(1)
  })

  test('is only there for a page that names it', async () => {
    const render = jest
      .fn()
      .mockResolvedValueOnce(page('https://a.test/og/site.png'))
      .mockResolvedValueOnce(page(cardUrl(siteUrl, '/other', ['x'])))
      .mockResolvedValueOnce(undefined)
    const { get, draw } = await startCards({ render })
    for (let i = 0; i < 3; i++) expect((await get(path)).status).toBe(404)
    expect(draw).not.toHaveBeenCalled()
  })

  test('that cannot be drawn is an error, and is tried again', async () => {
    const draw = jest
      .fn()
      .mockRejectedValueOnce(new Error('no font'))
      .mockResolvedValue(Buffer.from('png'))
    const { get } = await startCards({ draw })
    expect((await get(path)).status).toBe(503)
    expect(log.mock.calls.join()).toContain('no font')
    expect((await get(path)).status).toBe(200)
  })

  test('needs nothing of Drupal but the page', async () => {
    const read = async () => {
      throw new Error('away')
    }
    const { get, draw } = await startCards({ read })
    expect((await get(path)).status).toBe(200)
    expect(draw.mock.calls[0][0].document).toBeUndefined()
  })

  test('is drawn each time where nothing is to be kept', async () => {
    const { get, draw } = await startCards({ keep: 0 })
    const { headers } = await get(path)
    expect(headers['cache-control']).toBe('no-store')
    await get(path)
    expect(draw).toHaveBeenCalledTimes(2)
  })

  test('makes room for others', async () => {
    const urls = [1, 2, 3].map((id) => cardUrl(siteUrl, `/${id}`, ['x']))
    const render = jest.fn(async (path) => page(urls[path.slice(1) - 1]))
    const { get, draw } = await startCards({ render, keep: 2 })
    const cardOf = (id) => get(urls[id - 1].slice(siteUrl.length))
    await cardOf(1)
    await cardOf(2)
    await cardOf(1)
    await cardOf(3)
    await cardOf(1)
    expect(draw).toHaveBeenCalledTimes(3)
    await cardOf(2)
    expect(draw).toHaveBeenCalledTimes(4)
  })
})

test('says in the console what went wrong', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const read = jest.fn().mockRejectedValue(new Error('Drupal is away'))
  const { get } = await start({}, { read, log: undefined })
  expect((await get('/llms.txt')).status).toBe(503)
  expect(warn.mock.calls.join()).toContain('[@druxt-contrib/seo] Could not')
  warn.mockRestore()
})
