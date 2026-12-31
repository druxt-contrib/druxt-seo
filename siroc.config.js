const { cpSync, readdirSync } = require('fs')
const { resolve } = require('path')

// The module and everything it runs in Node are CommonJS as Node loads them,
// so they are copied as they are. mkdist, driven by the `runtime/` folder
// export, transpiles what runs in the browser.
module.exports = {
  hooks: {
    'build:extend'() {
      for (const name of readdirSync(resolve(__dirname, 'src'))) {
        if (name === 'runtime') continue
        cpSync(
          resolve(__dirname, 'src', name),
          resolve(__dirname, 'dist', name),
          {
            recursive: true,
          }
        )
      }
    },
    'build:extendRollup'(pkg, { rollupConfig }) {
      // Nothing is bundled with rollup.
      rollupConfig.splice(0, rollupConfig.length)
    },
  },
}
