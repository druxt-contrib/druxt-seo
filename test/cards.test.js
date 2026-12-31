/**
 * @jest-environment node
 */
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('fs')
const { tmpdir } = require('os')
const { join } = require('path')
const { cardOf } = require('../src/build/cards')
const { resolveCards } = require('../src/cards/options')
const { createPainter } = require('../src/cards/painter')
const design = require('../src/cards/design')
const { buildHead } = require('../src/lib/head')
const { resolveOptions } = require('../src/options')

const options = resolveOptions({
  siteUrl: 'https://a.test/shop',
  name: 'Shop',
  cards: true,
  sections: [{ path: '/blog', label: 'Blog' }],
})

/** A page as Nuxt writes it, with the head that the module makes. */
const html = (page, seo = options) => {
  const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const { meta } = buildHead({ ...seo, cards: 'v1' }, page)
  return `<head>${meta
    .map(
      ({ property, name, content }) =>
        `<meta ${property ? 'property' : 'name'}="${property || name}" content="${escape(content)}">`
    )
    .join('')}</head>`
}

describe('a card says what its page does', () => {
  test('from the head of the page', () => {
    const page = {
      path: '/blog/té',
      title: 'Tea "&" cake',
      description: 'Hot.',
    }
    expect(cardOf(html(page), options)).toEqual({
      address: expect.stringMatching(/^\/og\/blog\/t%C3%A9\.png\?v=\w+$/),
      title: 'Tea "&" cake',
      description: 'Hot.',
      url: 'https://a.test/shop/blog/t%C3%A9',
      path: '/blog/té',
      label: 'Blog',
    })
  })

  test('without the name of the site, however it is added', () => {
    const own = { ...options, shareTitle: 'Shop: %s!' }
    expect(cardOf(html({ path: '/', title: 'Tea' }, own), own).title).toBe(
      'Tea'
    )
    const whole = { path: '/', title: 'Tea', shareTitle: 'Only tea' }
    expect(cardOf(html(whole), options).title).toBe('Only tea')
  })

  test.each([
    ['another picture', '/tea.jpg'],
    ['a card of its own', '/og/tea.png'],
    ['a picture somewhere else', 'https://b.test/og/tea.png?v=1'],
  ])('and there is none for %s', (_, image) => {
    expect(cardOf(html({ path: '/', image }), options)).toBeUndefined()
  })

  test('and there is none for a page that is empty', () => {
    expect(cardOf('', options)).toBeUndefined()
  })
})

describe('drawing', () => {
  let dir
  let painter
  let warn
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'druxt-cards-'))
    warn = jest.fn()
  })
  afterEach(() => {
    if (painter) painter.close()
    painter = undefined
    rmSync(dir, { recursive: true })
  })
  const write = (name, text) => {
    mkdirSync(join(dir, 'app'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  const resolve = (cards = {}) =>
    resolveCards(
      { ...options, cards },
      { rootDir: dir, srcDir: join(dir, 'app'), from: [__dirname] }
    )
  const start = (cards, more) =>
    (painter = createPainter(resolve(cards), { warn, ...more }))
  const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)]
  const page = {
    title: 'Tea',
    description: 'Hot.',
    path: '/tea',
    url: 'https://a.test/shop/tea',
    label: 'Blog',
  }

  test('makes a picture of the size it says', async () => {
    const png = await start().draw(page)
    expect(png.toString('latin1', 1, 4)).toBe('PNG')
    expect(size(png)).toEqual([1200, 630])
  })

  test('has a logo and colors of the site', async () => {
    write(
      'logo.svg',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10"/></svg>'
    )
    const plain = await start().draw(page)
    painter.close()
    const own = await start({
      logo: 'logo.svg',
      colors: { accent: '#c00' },
    }).draw(page)
    expect(own.equals(plain)).toBe(false)
  })

  test("uses the site's own design, with all that is known of the page", async () => {
    write(
      'app/card.js',
      `module.exports = (page, { site, colors }) => {
        if (page.document.kg !== 2 || site.host !== 'a.test' || !colors.text)
          throw new Error('not told')
        return { type: 'div', props: { style: { display: 'flex' }, children: page.title } }
      }`
    )
    const { draw } = start({ design: '~/card.js' })
    const png = await draw({ ...page, document: { kg: 2 } })
    expect(size(png)).toEqual([1200, 630])
    await expect(draw({ ...page, document: {} })).rejects.toThrow('not told')
    // One card that fails doesn't stop the next.
    expect(size(await draw({ ...page, document: { kg: 2 } }))[0]).toBe(1200)
  })

  test('says which letters its fonts lack', async () => {
    await start().draw({ ...page, title: '日本 tea' })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('日本')
    expect(warn.mock.calls[0][0]).toContain('cards.fonts')
  })

  test('gives up on a design that never ends', async () => {
    write('app/card.js', 'module.exports = () => { for (;;); }')
    const { draw } = start({ design: '~/card.js' }, { timeout: 1500 })
    await expect(draw(page)).rejects.toThrow('1.5 seconds')
  })

  test('goes on after a design that ends the process', async () => {
    write(
      'app/card.js',
      `module.exports = ({ title }) => {
        if (title === 'End') process.exit()
        process.send({ id: 'not a card' })
        return { type: 'div', props: { children: title } }
      }`
    )
    const { draw } = start({ design: '~/card.js' })
    await expect(draw({ ...page, title: 'End' })).rejects.toThrow('ended')
    const both = await Promise.all([draw(page), draw(page)])
    expect(both.map(size)).toEqual([
      [1200, 630],
      [1200, 630],
    ])
  })

  test('starts again after it was closed', async () => {
    const { draw, close } = start()
    await draw(page)
    close()
    expect(size(await draw(page))).toEqual([1200, 630])
  })

  test('has another mark when anything it draws with changes', () => {
    write('logo.svg', '<svg/>')
    write('app/card.js', 'module.exports = 1')
    const marks = [
      resolve(),
      resolve({ version: 2 }),
      resolve({ colors: { accent: '#c00' } }),
      resolve({ logo: 'logo.svg' }),
      resolve({ design: '~/card.js' }),
    ].map(({ mark }) => mark)
    write('app/card.js', 'module.exports = 2')
    marks.push(resolve({ design: '~/card.js' }).mark)
    expect(new Set(marks).size).toBe(6)
    expect(resolve().mark).toBe(marks[0])
  })

  test('stops the build for what is not there', () => {
    expect(() => resolve({ logo: 'none.svg' })).toThrow('cards.logo')
    expect(() => resolve({ design: './none.js' })).toThrow('cards.design')
    expect(() => resolve({ fonts: [{ path: 'a.ttf', name: 'A' }] })).toThrow(
      'cards.fonts'
    )
    expect(() => resolve({ fonts: [{ path: 'a.ttf' }] })).toThrow('name')
    expect(() =>
      resolveCards(options, { rootDir: dir, srcDir: dir, from: [dir] })
    ).toThrow('npm install satori@0.33.4 @resvg/resvg-js')
  })
})

test('the design makes room for a long title', () => {
  const settings = {
    site: { name: 'Shop', host: 'a.test' },
    colors: {},
    font: 'A',
  }
  const sizeOf = (length) =>
    JSON.stringify(design({ title: 'x'.repeat(length) }, settings))
  expect(sizeOf(200)).toContain('"fontSize":52')
  expect(sizeOf(40)).toContain('"fontSize":68')
  expect(sizeOf(3)).toContain('"fontSize":84')
})

test('warns in the console of the build', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const from = { rootDir: __dirname, srcDir: __dirname }
  const cards = {}
  const site = resolveOptions({ siteUrl: 'https://a.test', name: 'A', cards })
  const { draw, close } = createPainter(resolveCards(site, from))
  await draw({ title: '茶', description: '', path: '/tea' })
  close()
  expect(warn.mock.calls.join()).toContain('[@druxt-contrib/seo] The card of')
  warn.mockRestore()
})
