---
'@druxt-contrib/seo': minor
---

The first release.

- Each page from Druxt's router gets its title, share tags and a canonical link to the frontend. A component says more of its page with `$druxtSeo.head()`, which also takes structured data.
- Where Drupal has Metatag, its title, description, share tags and `noindex` are used, with the site's address in place of Drupal's.
- The module makes `sitemap.xml`, `robots.txt`, `llms.txt` and `llms-full.txt`, from the content that the site lists. `documents` adds pages that aren't Drupal's, and `sections` describes the parts of a site.
- `cards` draws a share card for each page. A site can change its colors, logo and fonts, or theme it with a Druxt wrapper component for a type of content.
- All of it works with `nuxt generate`, `nuxt start` and, through `@druxt-contrib/seo/server`, a server of your own.
