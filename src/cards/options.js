const { existsSync, readFileSync } = require('fs')
const { extname, join, resolve } = require('path')
const { fingerprint } = require('../lib/urls')

const COLORS = { accent: '#0b6bcb', background: '#ffffff', text: '#1f2937' }

/** The module's own font, for a site that gives none and as a second to it. */
const FONTS = [
  { name: 'Source Sans 3', weight: 400, file: 'SourceSans3-Regular.ttf' },
  { name: 'Source Sans 3', weight: 700, file: 'SourceSans3-Bold.ttf' },
].map(({ file, ...font }) => ({
  ...font,
  path: join(__dirname, 'fonts', file),
}))

const TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

const fail = (problem) => {
  throw new Error(`[@druxt-contrib/seo] druxt.seo.cards${problem}`)
}

/**
 * What cards are drawn with, checked while a build starts and not when the
 * first card is asked for.
 *
 * @param {object} options - The module's options.
 * @param {object} site - Where to look.
 * @param {string} site.rootDir - The root of the site.
 * @param {string} site.srcDir - The folder that `~` stands for.
 * @param {string[]} [site.from] - Where the site's packages are found from.
 * @returns {object} What `createPainter` needs, and `mark`, which is another
 *   one whenever the design is.
 */
const resolveCards = (
  { siteUrl, name, cards },
  { rootDir, srcDir, from = [rootDir, __dirname] }
) => {
  const fileOf = (option, path) => {
    const file = /^[~@]\//.test(path)
      ? join(srcDir, path.slice(2))
      : resolve(rootDir, path)
    if (!existsSync(file)) fail(`.${option} has no file at ${file}`)
    return file
  }
  const packageOf = (id) => {
    try {
      return require.resolve(id, { paths: from })
    } catch {
      return fail(
        ' needs two packages that are not there: npm install satori@0.33.4 @resvg/resvg-js'
      )
    }
  }

  const { colors, design, fonts = [], logo, version } = cards
  const files = {
    design: design ? fileOf('design', design) : join(__dirname, 'design.js'),
    fonts: [
      ...fonts.map((font) => {
        if (!font.name) fail('.fonts needs a name for each font')
        return { weight: 400, ...font, path: fileOf('fonts', font.path) }
      }),
      ...FONTS,
    ],
    logo: logo && fileOf('logo', logo),
  }
  const settings = {
    site: { name, url: siteUrl, host: new URL(siteUrl).host },
    colors: { ...COLORS, ...colors },
    font: files.fonts[0].name,
    logo:
      files.logo &&
      `data:${TYPES[extname(files.logo).toLowerCase()]};base64,${readFileSync(
        files.logo
      ).toString('base64')}`,
  }
  return {
    settings,
    design: files.design,
    fonts: files.fonts,
    satori: packageOf('satori'),
    resvg: packageOf('@resvg/resvg-js'),
    mark: fingerprint(
      JSON.stringify([
        settings,
        fonts,
        version,
        readFileSync(files.design, 'utf8'),
      ])
    ),
  }
}

module.exports = { resolveCards }
