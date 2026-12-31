# Options

These go under `druxt.seo` in `nuxt.config.js`, or beside the module's name
under `modules`.

| Option            | Type                 | Default  | Description                                                                           |
| ----------------- | -------------------- | -------- | ------------------------------------------------------------------------------------- |
| `siteUrl`         | string               | required | The full address of the site, with any folder it's in                                 |
| `name`            | string               | required | The name of the site                                                                  |
| `title`           | string or object     | `name`   | The title of the front page, and of a page without one                                |
| `description`     | string or object     | none     | The description of a page without one, and the summary in `llms.txt`                  |
| `card`            | string               | none     | The path or address of the share picture. It has to be 1200 by 630 pixels             |
| `twitter`         | string               | none     | The site's account on X, such as `@druxtjs`                                           |
| `languages`       | string[]             | none     | [The languages to read](files.md#languages)                                           |
| `content`         | object[]             | none     | [The content to list](files.md#content-entries)                                       |
| `llms.intro`      | string               | none     | Markdown to put under the description in `llms.txt`                                   |
| `llms.links`      | object[]             | none     | More links for `llms.txt`, each with a `title`, `url` and `description`               |
| `sitemap.exclude` | (string \| RegExp)[] | none     | Paths to leave out of the sitemap. A string also takes the paths below it, except `/` |
| `robots.disallow` | string[]             | none     | Paths for search engines to stay out of                                               |

A site in more than one language gives a title and a description for each, by
the prefix that Drupal has for it. The first is the one in `llms.txt`:

```js
title: { en: 'Tea, by post', es: 'Té por correo' },
```

A site with another address in each environment can read it from one:

```js
siteUrl: process.env.SITE_URL || 'https://example.com',
```
