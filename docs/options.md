# Options

These go under `druxt.seo` in `nuxt.config.js`, or beside the module's name
under `modules`.

| Option            | Type                 | Default  | Description                                                                           |
| ----------------- | -------------------- | -------- | ------------------------------------------------------------------------------------- |
| `siteUrl`         | string               | required | The full address of the site, with any folder it's in                                 |
| `name`            | string               | required | The name of the site                                                                  |
| `title`           | string or object     | `name`   | The title of the front page, and of a page without one                                |
| `description`     | string or object     | none     | The description of a page without one, and the summary in `llms.txt`                  |
| `shareTitle`      | string               | none     | How a title reads on a share card, with `%s` where the title goes                     |
| `card`            | string               | none     | The path or address of the share picture. It has to be 1200 by 630 pixels             |
| `cards`           | true or object       | none     | [Draws a share card for each page](cards.md)                                          |
| `twitter`         | string               | none     | The site's account on X, such as `@druxtjs`                                           |
| `sections`        | object[]             | none     | [Descriptions and labels for parts of the site](heads.md#sections)                    |
| `languages`       | string[]             | none     | [The languages to read](files.md#languages)                                           |
| `content`         | object[]             | none     | [The content to list](files.md#content-entries)                                       |
| `documents`       | function             | none     | [Changes the list of pages](files.md#pages-from-somewhere-else), and adds to it       |
| `llms.intro`      | string               | none     | Markdown to put under the description in `llms.txt`                                   |
| `llms.links`      | object[]             | none     | More links for `llms.txt`, each with a `title`, `url` and `description`               |
| `llms.query`      | object or string     | none     | [Marks for the links](files.md#marked-links) in `llms.txt`                            |
| `llms.fullQuery`  | object or string     | none     | The same, for `llms-full.txt`                                                         |
| `sitemap.exclude` | (string \| RegExp)[] | none     | Paths to leave out of the sitemap. A string also takes the paths below it, except `/` |
| `sitemap.paths`   | string[]             | none     | More paths for the sitemap of [a site that runs](files.md#a-site-that-runs)           |
| `robots.disallow` | string[]             | none     | Paths for search engines to stay out of                                               |
| `maxAge`          | number               | `300`    | The seconds to keep a file, on a site that runs                                       |

A site in more than one language gives a title and a description for each, by
the prefix that Drupal has for it. The first is the one in `llms.txt`:

```js
title: { en: 'Tea, by post', es: 'Té por correo' },
```

A site with another address in each environment can read it from one:

```js
siteUrl: process.env.SITE_URL || 'https://example.com',
```
