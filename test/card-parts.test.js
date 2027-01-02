/**
 * @jest-environment node
 */
const { cardElements } = require('../src/cards/html')
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('fs')
const { createServer } = require('http')
const { tmpdir } = require('os')
const { join } = require('path')
const { loadPictures } = require('../src/cards/pictures')

const of = (html) =>
  cardElements(
    `<html><body><div id="druxt-seo-card">${html}</div></body></html>`
  )
const el = (type, props) => ({ type, props })

test('takes the card out of a page, with its styles', () => {
  expect(
    of(
      `<div data-fetch-key="a" style="font-family:&quot;A B&quot;;margin-top:4px;background:url(data:image/png;base64,AA)"><!---->Tea &amp; cake</div>`
    )
  ).toEqual(
    el('div', {
      style: {
        fontFamily: '"A B"',
        marginTop: '4px',
        background: 'url(data:image/png;base64,AA)',
      },
      children: 'Tea & cake',
    })
  )
})

test('goes past the elements that Druxt puts around a wrapper', () => {
  expect(of('<div><div> <p style="color:red">Tea</p>\n </div></div>')).toEqual(
    el('p', { style: { color: 'red' }, children: 'Tea' })
  )
})

test('lays out elements that say nothing of it', () => {
  // Satori refuses an element with more than one child and no display.
  const { props } = of(
    '<section><h1>Tea</h1><p>Hot <b>now</b></p><div style="display:block">A</div></section>'
  )
  expect(props.style).toEqual({ display: 'flex', flexDirection: 'column' })
  const [, p, block] = props.children
  expect(p.props.style).toEqual({ display: 'flex', flexWrap: 'wrap' })
  expect(p.props.children).toEqual([
    'Hot\u00a0',
    el('b', { style: {}, children: 'now' }),
  ])
  expect(block.props.style).toEqual({ display: 'block' })
})

test('keeps classes for Tailwind, pictures and drawings', () => {
  const { props } = of(
    '<div class="flex p-4"><img src="/a.png" width="40" alt="A"><svg viewBox="0 0 9 9"><path d="M0 0" stroke-width="2"/></svg></div>'
  )
  expect(props.tw).toBe('flex p-4')
  expect(props.style).toEqual({})
  expect(props.children[0]).toEqual(
    el('img', { style: {}, src: '/a.png', width: '40', alt: 'A' })
  )
  expect(props.children[1]).toEqual(
    el('svg', {
      style: {},
      viewBox: '0 0 9 9',
      children: [el('path', { style: {}, d: 'M0 0', 'stroke-width': '2' })],
    })
  )
})

test('leaves out what is not to be seen', () => {
  expect(of('<p>Tea<script>1</script><style>a{}</style></p>')).toEqual(
    el('p', { style: {}, children: 'Tea' })
  )
})

test('finds nothing in a page without a card', () => {
  expect(cardElements('<p>Tea</p>')).toBeUndefined()
  expect(of(' ')).toBeUndefined()
})

test('gives a lone element the full width, as a browser does', () => {
  expect(of('<div style="color:red"><p>Tea</p></div>').props.style).toEqual({
    color: 'red',
    display: 'flex',
    flexDirection: 'column',
  })
})

test('lays out a block with parts, which Satori has no word for', () => {
  const { props } = of(
    '<div style="display:block;color:red">Hot<p class="block">tea <b>now</b></p></div>'
  )
  expect(props.style).toMatchObject({
    display: 'flex',
    flexDirection: 'column',
  })
  expect(props.children[1].props.style.display).toBe('flex')
})

test('keeps the spaces between words, which Satori drops at an edge', () => {
  const words = (html) => {
    const text = (part) =>
      typeof part === 'string'
        ? part
        : []
            .concat(part.props.children || [])
            .map(text)
            .join('')
    return text(of(html)).replace(/\u00a0/g, '_')
  }
  expect(words('<p><b>A</b> <i>B</i></p>')).toBe('A_B')
  expect(words('<p><b>A</b>\n<i> B </i> C <b>D</b> </p>')).toBe('A_B_C_D')
  expect(words('<p><b>A</b><i> B</i></p>')).toBe('A_B')
  // None at the edges of a block, or between blocks.
  expect(words('<div> <p> A </p> <p>B</p> </div>')).toBe('AB')
  expect(words('<div style="display:flex"> <b>A</b> <b> B</b> </div>')).toBe(
    'AB'
  )
})

test('has text that is in no element of its own', () => {
  expect(of('Tea').props.children).toBe('Tea')
})

const PNG = Buffer.from('\x89PNG', 'latin1')
let baseUrl
let dir
let server
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'druxt-seo-'))
  mkdirSync(join(dir, 'static'))
  mkdirSync(join(dir, 'client'))
  writeFileSync(join(dir, 'secret.png'), PNG)
  writeFileSync(join(dir, 'static/té.png'), PNG)
  writeFileSync(join(dir, 'client/b.jpg'), Buffer.from('\xff\xd8', 'latin1'))
  const files = {
    '/sites/a.gif': [200, 'GIF89a'],
    '/a.svg?c=1': [200, '<?xml version="1.0"?><svg xmlns="x"/>'],
    '/a.webp': [200, 'RIFF'],
    '/large.png': [200, Buffer.alloc(11 * 1024 * 1024)],
  }
  server = createServer(({ url }, response) => {
    if (url === '/slow.png') return
    if (url === '/moved.gif') {
      return response.writeHead(302, { Location: '/sites/a.gif' }).end()
    }
    if (url === '/loop.gif') {
      return response.writeHead(302, { Location: url }).end()
    }
    if (url === '/astray.gif') {
      return response.writeHead(302, { Location: 'http://[' }).end()
    }
    if (url === '/cut.gif') {
      response.writeHead(200, { 'Content-Length': 99 })
      return response.write('GIF89a', () => response.destroy())
    }
    const [status, body] = files[url] || [404, 'No']
    response.writeHead(status).end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})
afterAll(async () => {
  rmSync(dir, { recursive: true })
  server.closeAllConnections && server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})

/** A card with one picture, after the module has looked for it. */
const load = async (src, site) => {
  const picture = { type: 'img', props: { style: {}, src } }
  const inner = { type: 'div', props: { children: ['Tea', picture] } }
  const card = { type: 'div', props: { children: [inner] } }
  const folders = [
    ['https://cdn.test/_nuxt/', join(dir, 'client')],
    ['/', join(dir, 'static')],
  ]
  const lost = await loadPictures(card, {
    folders,
    baseUrl: `${baseUrl}/`,
    timeout: 200,
    ...site,
  })
  const [, found] = inner.props.children
  return { lost, src: found && found.props.src.split(',')[0] }
}

test.each([
  ['data:image/webp;base64,AA', 'data:image/webp;base64'],
  ['/t%C3%A9.png?v=1', 'data:image/png;base64'],
  ['https://cdn.test/_nuxt/b.jpg', 'data:image/jpeg;base64'],
  // A server has Drupal's files under its own address.
  ['/sites/a.gif', 'data:image/gif;base64'],
])('finds %s', async (src, start) => {
  expect(await load(src)).toEqual({ lost: [], src: start })
})

test.each([
  ['/a.svg?c=1', 'data:image/svg+xml;base64'],
  ['/moved.gif', 'data:image/gif;base64'],
])('fetches %s from its full address', async (path, start) => {
  expect(await load(baseUrl + path)).toEqual({ lost: [], src: start })
})

test.each([
  ['/none.png', '404'],
  ['/a.webp', 'not a PNG'],
  ['/loop.gif', '302'],
  ['/large.png', '10 MB'],
  ['/slow.png', 'too long'],
  ['/astray.gif', 'URL'],
  ['/cut.gif', 'aborted'],
  ['/..%2Fsecret.png', '404'],
  ['/%zz.png', 'URI'],
  ['file:///etc/hosts', 'no address'],
  ['//a.test/a.png', 'no address'],
  [undefined, 'no address'],
])('leaves out %s, and says why', async (path, reason) => {
  const { lost, src } = await load(path)
  expect(src).toBeUndefined()
  expect(lost).toEqual([expect.stringContaining(reason)])
})

test('fetches from an address in capitals', async () => {
  const { lost } = await load('HTTPS://127.0.0.1:1/a.png')
  expect(lost.join()).toContain('ECONNREFUSED')
})

test('has no other place to look for a site without Drupal', async () => {
  const { lost } = await load('/none.png', { baseUrl: undefined })
  expect(lost.join()).toContain('no such file')
})
