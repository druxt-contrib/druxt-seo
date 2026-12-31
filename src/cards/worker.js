/**
 * Draws cards, in a process of its own: inside Nuxt 2's, where the module
 * loader is patched, Satori and Resvg end the process.
 */
const { readFileSync } = require('fs')
const { pathToFileURL } = require('url')

const size = { width: 1200, height: 630 }

/** What a file exports, whichever kind of module it is. */
const load = async (file) => {
  const { default: main, ...rest } = await import(pathToFileURL(file).href)
  return (main && main.default) || main || rest
}

let tools
const start = async ({ design, fonts, satori, resvg, settings }) => ({
  design: await load(design),
  satori: await load(satori),
  Resvg: (await load(resvg)).Resvg,
  settings,
  fonts: fonts.map(({ path, name, weight, style = 'normal' }) => ({
    name,
    weight,
    style,
    data: readFileSync(path),
  })),
})

const draw = async (page) => {
  const { design, satori, Resvg, settings, fonts } = await tools
  const missing = new Set()
  const svg = await satori(await design(page, settings), {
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
  }
}

process.on('message', async ({ config, id, page }) => {
  if (config) {
    tools = start(config)
    // Each card reports what went wrong here.
    tools.catch(() => {})
    return
  }
  try {
    process.send({ id, ...(await draw(page)) })
  } catch (error) {
    process.send({ id, error: error.message })
  }
})
