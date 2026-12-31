#!/usr/bin/env bash
# What a consumer's install must hold: the module loads, and the files it
# gives Nuxt by path are in the tarball.
set -euo pipefail
cd "$1"
dir=node_modules/@druxt-contrib/seo
for f in dist/index.js dist/build/generate.js dist/lib/head.js \
  dist/runtime/DruxtSeoPage.vue dist/templates/plugin.js; do
  test -f "$dir/$f" || { echo "missing from the tarball: $f" >&2; exit 1; }
done
node -e "
const m = require('@druxt-contrib/seo')
if (typeof m !== 'function') throw new Error('the module is not a function')
console.log('installs and loads:', require('@druxt-contrib/seo/package.json').version)
"
