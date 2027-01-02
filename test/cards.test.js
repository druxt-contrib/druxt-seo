/**
 * @jest-environment node
 */
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('fs')
const { tmpdir } = require('os')
const { join } = require('path')
const { cardOf } = require('../src/build/cards')
const { resolveCards } = require('../src/cards/options')
const { createPainter } = require('../src/cards/painter')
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

  test.each(['Tea | Shop', 'Tea - Shop', 'Tea – Shop'])(
    'without the name in a whole title from Drupal, %s',
    (shareTitle) => {
      const page = { path: '/', shareTitle }
      expect(cardOf(html(page), options).title).toBe('Tea')
    }
  )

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
  const page = (text = 'Tea', style = '') => ({
    path: '/tea',
    html: `<div id="druxt-seo-card"><div style="width:100%;${style}">${text}</div></div>`,
  })

  test('makes a picture of the size it says', async () => {
    const png = await start().draw(page())
    expect(png.toString('latin1', 1, 4)).toBe('PNG')
    expect(size(png)).toEqual([1200, 630])
  })

  test('draws what the page shows', async () => {
    const { draw } = start()
    const plain = await draw(page())
    expect((await draw(page('Tea', 'color:#c00'))).equals(plain)).toBe(false)
    expect((await draw(page('Coffee'))).equals(plain)).toBe(false)
    expect((await draw(page())).equals(plain)).toBe(true)
  })

  test('says when the site gave it no card', async () => {
    const { draw } = start()
    const none = draw({ path: '/tea', html: '<p>Tea</p>' })
    await expect(none).rejects.toThrow('no card')
    // One card that fails doesn't stop the next.
    expect(size(await draw(page()))).toEqual([1200, 630])
  })

  test('has the pictures of the site, and names those it lost', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      'base64'
    )
    write('red.png', png)
    const { draw } = start({}, { folders: [['/', dir]] })
    const withPicture = (src) =>
      draw(page(`<img src="${src}" style="width:600px;height:600px"><b>A</b>`))
    const red = await withPicture('/red.png')
    expect(warn).not.toHaveBeenCalled()
    expect((await withPicture('/none.png')).equals(red)).toBe(false)
    expect(warn.mock.calls.join()).toContain('/tea has no picture from /none')
  })

  test('says which letters its fonts lack', async () => {
    await start().draw(page('日本 tea'))
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('日本')
    expect(warn.mock.calls[0][0]).toContain('cards.fonts')
  })

  test('gives up on a card that takes too long', async () => {
    const { draw } = start({}, { timeout: 1 })
    await expect(draw(page())).rejects.toThrow('0.001 seconds')
  })

  test('goes on after its process ends', async () => {
    const { draw } = start()
    const lost = draw(page())
    process
      ._getActiveHandles()
      .find(
        ({ spawnargs, killed }) =>
          !killed && `${spawnargs}`.includes('worker.js')
      )
      .kill('SIGKILL')
    await expect(lost).rejects.toThrow('ended')
    const both = await Promise.all([draw(page()), draw(page())])
    expect(both.map(size)).toEqual([
      [1200, 630],
      [1200, 630],
    ])
  })

  test('starts again after it was closed', async () => {
    const { draw, close } = start()
    await draw(page())
    close()
    expect(size(await draw(page()))).toEqual([1200, 630])
  })

  test('has another mark when anything it draws with changes', () => {
    write('logo.svg', '<svg/>')
    const marks = [
      resolve(),
      resolve({ version: 2 }),
      resolve({ colors: { accent: '#c00' } }),
      resolve({ logo: 'logo.svg' }),
    ].map(({ mark }) => mark)
    expect(new Set(marks).size).toBe(4)
    expect(resolve().mark).toBe(marks[0])
  })

  test('stops the build for what is not there', () => {
    expect(() => resolve({ logo: 'none.svg' })).toThrow('cards.logo')
    expect(() => resolve({ fonts: [{ path: 'a.ttf', name: 'A' }] })).toThrow(
      'cards.fonts'
    )
    expect(() => resolve({ fonts: [{ path: 'a.ttf' }] })).toThrow('name')
    expect(() =>
      resolveCards(options, { rootDir: dir, srcDir: dir, from: [dir] })
    ).toThrow('npm install satori@0.33.4 @resvg/resvg-js')
  })
})

test('warns in the console of the build', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const from = { rootDir: __dirname, srcDir: __dirname }
  const cards = {}
  const site = resolveOptions({ siteUrl: 'https://a.test', name: 'A', cards })
  const { draw, close } = createPainter(resolveCards(site, from))
  await draw({ path: '/tea', html: '<div id="druxt-seo-card">茶</div>' })
  close()
  expect(warn.mock.calls.join()).toContain('[@druxt-contrib/seo] The card of')
  warn.mockRestore()
})
