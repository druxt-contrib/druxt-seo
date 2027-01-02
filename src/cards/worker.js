/**
 * Draws cards, in a process of its own: inside Nuxt 2's, where the module
 * loader is patched, Satori and Resvg end the process.
 */
const { readFileSync } = require('fs')
const { pathToFileURL } = require('url')
const { cardElements } = require('./html')
const { loadPictures } = require('./pictures')

const size = { width: 1200, height: 630 }

/** What a file exports, whichever kind of module it is. */
const load = async (file) => {
  const { default: main, ...rest } = await import(pathToFileURL(file).href)
  return (main && main.default) || main || rest
}

let tools
const start = async ({ fonts, satori, resvg, site }) => ({
  satori: await load(satori),
  Resvg: (await load(resvg)).Resvg,
  site,
  fonts: fonts.map(({ path, name, weight, style = 'normal' }) => ({
    name,
    weight,
    style,
    data: readFileSync(path),
  })),
})

const draw = async (html) => {
  const { satori, Resvg, fonts, site } = await tools
  const card = cardElements(html)
  if (!card) {
    throw new Error(
      'The site gave no card. Is @druxt-contrib/seo in its modules?'
    )
  }
  const root = {
    type: 'div',
    props: {
      style: { ...size, display: 'flex', fontFamily: fonts[0].name },
      children: [card],
    },
  }
  const lost = await loadPictures(root, site)
  const missing = new Set()
  const svg = await satori(root, {
    ...size,
    fonts,
    // Satori asks for the letters that no font has.
    loadAdditionalAsset: async (_, letters) => {
      missing.add(letters)
      return []
    },
  })
  return {
    picture: new Resvg(svg).render().asPng(),
    missing: [...missing].join(''),
    lost,
  }
}

process.on('message', async ({ config, id, html }) => {
  if (config) {
    tools = start(config)
    // Each card reports what went wrong here.
    tools.catch(() => {})
    return
  }
  try {
    process.send({ id, ...(await draw(html)) })
  } catch (error) {
    process.send({ id, error: error.message })
  }
})
