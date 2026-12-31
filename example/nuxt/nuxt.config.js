import fs from 'fs'
import path from 'path'

// The Drupal backend this example talks to.
//
// DRUXT_BASE_URL first, so CI can point the example at whatever backend it
// has without editing a tracked file. Then the BASE_URL that
// example/drupal/.devtools/start writes to example/.env, so the Docker-free
// backend is found without copying a URL between terminals. The DDEV host is
// the last resort, and is one of the development domains the private-host
// lint allows.
function readDotenvBaseUrl() {
  try {
    const contents = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8')
    const match = contents.match(/^\s*BASE_URL\s*=\s*(.*?)\s*$/m)
    return match ? match[1].replace(/^(['"])(.*)\1$/, '$2') : null
  } catch {
    return null
  }
}

const baseUrl =
  process.env.DRUXT_BASE_URL ||
  readDotenvBaseUrl() ||
  'http://druxt-seo.ddev.site'

export default {
  // No pages/ folder: Druxt's router renders every path, and the module gives
  // each one its title, canonical link and share tags.
  modules: ['druxt-site', '@druxt-contrib/seo'],
  druxt: {
    baseUrl,
    seo: {
      siteUrl: process.env.SITE_URL || 'http://localhost:3000',
      name: 'Druxt SEO',
      title: 'Druxt SEO example',
      description: 'A Drupal site with a Druxt frontend.',
      cards: { colors: { accent: '#0b7a4b' } },
      sections: [{ path: '/about', description: 'About the tea.' }],
      content: [{ type: 'node--article', label: 'Posts', sort: 'title' }],
    },
  },
}
