<!-- vale off -->
<!-- The alt text describes what the banner shows: the @druxt-contrib/seo mark, name and description. The name-colon-description form trips ColonUsage. -->
<a href="https://druxtjs.org">
  <img src="https://raw.githubusercontent.com/druxt-contrib/druxt-seo/0.x/.github/banner.svg" alt="@druxt-contrib/seo: SEO module for Druxt">
</a>
<!-- vale on -->

# @druxt-contrib/seo

[![npm](https://img.shields.io/npm/v/@druxt-contrib/seo)](https://www.npmjs.com/package/@druxt-contrib/seo)
[![npm@dev](https://img.shields.io/npm/v/@druxt-contrib/seo/dev)](https://www.npmjs.com/package/@druxt-contrib/seo/v/dev)
[![Docs](https://img.shields.io/badge/docs-online-blue)](https://contrib.druxtjs.org/druxt-seo/)
[![CI](https://github.com/druxt-contrib/druxt-seo/actions/workflows/ci.yml/badge.svg?branch=0.x)](https://github.com/druxt-contrib/druxt-seo/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/druxt-contrib/druxt-seo/branch/0.x/graph/badge.svg)](https://codecov.io/gh/druxt-contrib/druxt-seo)
[![Known Vulnerabilities](https://snyk.io/test/github/druxt-contrib/druxt-seo/badge.svg?targetFile=package.json)](https://snyk.io/test/github/druxt-contrib/druxt-seo?targetFile=package.json)
[![Discord](https://img.shields.io/discord/753866667590680587?label=discord&logo=discord&logoColor=white)](https://discord.druxtjs.org)

> SEO module for Druxt

What search engines, share cards and assistants read of a
[Druxt](https://druxtjs.org) site, made from Drupal's content.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [A page's own head](#a-pages-own-head)
- [The files](#the-files)
- [Options](#options)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [More documentation](#more-documentation)

## Features

- Gives each Druxt page its title, share tags and a canonical link to the
  frontend. Druxt's own canonical link names Drupal's address.
- Uses the tags of Drupal's [Metatag](docs/heads.md#drupals-metatag) module,
  where Drupal has it, with the site's address in place of Drupal's.
- Has one helper for a component that knows more, such as a post's picture.
- Draws a [share card](docs/cards.md) for each page, themed with a Druxt wrapper
  component.
- Makes `sitemap.xml` and `robots.txt`.
- Makes [`llms.txt`](https://llmstxt.org) and `llms-full.txt`, with the text
  of the content you choose as Markdown.
- Generates a page for all of that content, even where nothing links to it.
- Works with `nuxt generate`, `nuxt start` and a server of your own.
- Reads Drupal as an anonymous visitor, so an unpublished post stays out.

## Requirements

- Nuxt 2 with Druxt 0.26 or a later 0.x release.
- Node 16.20.1 or later.
- For share cards, `satori` and `@resvg/resvg-js`.

## Quick start

1. Install the module:

   ```sh
   npm install @druxt-contrib/seo
   ```

2. Add it to `nuxt.config.js`:

   ```js
   export default {
     modules: ['druxt-site', '@druxt-contrib/seo'],
     druxt: {
       baseUrl: 'https://drupal.example.com',
       seo: {
         siteUrl: 'https://example.com',
         name: 'Example',
         description: 'Tea, by post.',
         card: '/share.png',
         content: [{ type: 'node--article', label: 'Blog', sort: '-created' }],
       },
     },
   }
   ```

3. Generate the site:

   ```sh
   npx nuxt generate
   ```

To check it, open `dist/sitemap.xml` and `dist/llms.txt`. With `nuxt start`, open
`/sitemap.xml` and `/llms.txt` on the site.

## A page's own head

A page starts with what Drupal's
[Metatag](docs/heads.md#drupals-metatag) has for it. Without that, it has its
title from Drupal, and the site's description and share card. The wrapper component of a post can say more:

```vue
<!-- components/druxt/entity/node/article/Default.vue -->
<template>
  <article>
    <slot />
  </article>
</template>

<script>
import { DruxtEntityMixin } from 'druxt-entity'

export default {
  mixins: [DruxtEntityMixin],
  head() {
    const { title, body } = this.entity.attributes
    return this.$druxtSeo.head({
      type: 'article',
      // For a post that has nothing of its own in Drupal's Metatag.
      fallback: {
        title,
        description: this.$druxtSeo.describe((body || {}).summary),
      },
    })
  },
}
</script>
```

[Page heads](docs/heads.md) covers pictures and structured data.

## The files

| File            | Holds                                                    |
| --------------- | -------------------------------------------------------- |
| `sitemap.xml`   | The pages that search engines may list                   |
| `robots.txt`    | The address of the sitemap, and the paths to stay out of |
| `llms.txt`      | A link and a line about each page of `content`           |
| `llms-full.txt` | The text of those pages                                  |

A file of the same name in `static/` is kept. [Files](docs/files.md) covers
what goes in each one.

## Options

These go under `druxt.seo`:

| Option        | Default  | Description                                                      |
| ------------- | -------- | ---------------------------------------------------------------- |
| `siteUrl`     | required | The full address of the site                                     |
| `name`        | required | The name of the site                                             |
| `title`       | `name`   | The title of the front page                                      |
| `description` | none     | A line about the site, for a page with no description of its own |
| `card`        | none     | The picture for a shared link, 1200 by 630 pixels                |
| `cards`       | none     | Draws a picture for each page                                    |
| `languages`   | none     | The languages to read content in, such as `['en', 'es']`         |
| `content`     | none     | The content for `llms.txt`, and pages to always generate         |

[Options](docs/options.md) lists them all.

## Limits

- Nuxt 2 and Druxt 0.x only. Druxt 2 comes later.
- The files of a generated site change when it's next generated.
- The sitemap of a site that runs has the pages you list, since a server can't
  tell which others exist.
- Drupal's [Metatag](https://www.drupal.org/project/metatag) gives tags for
  content only. A listing or an error page has the module's own.
- `hreflang` links come from Metatag. Without it there are none.

## Troubleshooting

- **The build stops with "Could not read".** Drupal didn't answer, or a visitor
  can't list that type of content. Half of the content would be worse than no
  new files, so the module stops.
- **A page isn't in the sitemap.** It isn't one that
  [the sitemap lists](docs/files.md#sitemapxml).
- **A share card shows an old picture.** The service that shows it keeps a
  copy. Most have a page that reads yours again.

[Troubleshooting](docs/troubleshooting.md) covers the rest.

## More documentation

These pages are also published as a [documentation site](https://contrib.druxtjs.org/druxt-seo/).

- [Page heads](docs/heads.md)
- [Share cards](docs/cards.md)
- [Files](docs/files.md)
- [Options](docs/options.md)
- [Troubleshooting](docs/troubleshooting.md)
- [The example](https://github.com/druxt-contrib/druxt-seo/tree/0.x/example),
  a Nuxt site and a Drupal site
- [Contributing](CONTRIBUTING.md)

## Licence

[MIT](LICENSE).
