# Files

- [sitemap.xml](#sitemapxml)
- [robots.txt](#robotstxt)
- [llms.txt and llms-full.txt](#llmstxt-and-llms-fulltxt)
- [Content entries](#content-entries)
- [Pages from somewhere else](#pages-from-somewhere-else)
- [Marked links](#marked-links)
- [Languages](#languages)
- [What Drupal is asked for](#what-drupal-is-asked-for)
- [A site that runs](#a-site-that-runs)
- [A file of your own](#a-file-of-your-own)

`nuxt generate` writes these to the root of the site when the last page is
done. [A site that runs](#a-site-that-runs) makes them when they're asked for.

## sitemap.xml

It lists each page that:

- was generated without an error
- has a canonical link to its own address
- doesn't ask to stay out of search with `noindex`
- isn't in `sitemap.exclude`

An editor can ask for `noindex` in [Drupal's Metatag](heads.md#drupals-metatag).

A second address for a page, such as `/node/1`, has the canonical link of the
first, so it's left out.

A page of `content` has the day it last changed in Drupal. Other pages have no
date, since the build has no true one to give.

## robots.txt

It lets search engines read the whole site, apart from the paths in
`robots.disallow`, and names the sitemap. Search engines read it from the root
of a host, so a site in a folder needs its own way to serve it.

## llms.txt and llms-full.txt

[`llms.txt`](https://llmstxt.org) is an index of the site for assistants, and
`llms-full.txt` has the text itself. Both are made from `content` and
[`documents`](#pages-from-somewhere-else), and a site without those has neither.

```js
seo: {
  content: [
    { type: 'node--article', label: 'Blog', sort: '-created' },
    { type: 'node--page', label: 'Pages' },
  ],
  llms: {
    intro: 'A shop on Drupal, with a frontend in Nuxt.',
    links: [{ title: 'Druxt', url: 'https://druxtjs.org' }],
  },
}
```

A page is generated for each of these, even where no other page links to it.

## Content entries

| Field      | Default    | Description                                                        |
| ---------- | ---------- | ------------------------------------------------------------------ |
| `type`     | required   | The JSON:API type, such as `node--article`                         |
| `label`    | required   | The heading of its section                                         |
| `text`     | `['body']` | The text fields to write. The first one also gives the description |
| `sort`     | none       | The JSON:API sort, such as `-created`                              |
| `include`  | none       | Relationships to load for `document`                               |
| `document` | none       | A function that changes what is written, or leaves an item out     |

`document(resource, included, document)` gets the JSON:API resource, what came
with it, and what the module made of it. It returns the fields to change, or
`false` to leave the item out:

```js
{
  type: 'product--tea',
  label: 'Teas',
  include: ['variations'],
  document: ({ attributes }, included, { description }) =>
    attributes.field_in_stock && {
      description: `${attributes.field_price}. ${description}`,
      lines: [`Price: ${attributes.field_price}`],
    },
}
```

| Field         | Description                                                   |
| ------------- | ------------------------------------------------------------- |
| `title`       | The title                                                     |
| `description` | The line about it in `llms.txt`                               |
| `lines`       | Facts in plain text, written as a list above the text         |
| `html`        | The text, as HTML. It's written as Markdown, without pictures |
| `path`        | The path of its page, without the prefix of a language        |

An item with no title, or no path of its own, is left out with a warning. A node
without an alias has `/node/<id>`, and the one at the front page has the address
of the home page.

The same fields work in [`documents`](#pages-from-somewhere-else), which has a few
more.

Both files list the pages that are in the sitemap. The build names each item it
leaves out because its page failed, redirects or isn't in the sitemap. One
exception is a document with `sitemap: false`, which stays in both files. Give it
`llms: false` as well to leave it out of them.

## Pages from somewhere else

`documents` is a function that gets every document and returns the final list. It
can add pages that aren't Drupal's, and change or leave out the ones that are:

```js
documents: async (documents) => [
  ...documents,
  ...(await readGuides()).map(({ slug, title, summary, text, date }) => ({
    path: `/guides/${slug}`,
    label: 'Guides',
    title,
    description: summary,
    markdown: text,
    changed: date,
  })),
],
```

A document has these fields beside the ones above:

| Field       | Description                                                      |
| ----------- | ---------------------------------------------------------------- |
| `label`     | The heading of its section                                       |
| `markdown`  | The text, as Markdown, in place of `html`                        |
| `changed`   | The day it changed, for the sitemap                              |
| `published` | The day it was published, written above its text                 |
| `optional`  | `true` puts it under "Optional", which an assistant may skip     |
| `llms`      | `'index'` or `'full'` for one file only, and `false` for neither |
| `sitemap`   | `false` leaves it out of the sitemap                             |

A site can use `documents` without `content`. Drupal is then asked only for the
prefixes of [`languages`](#languages), if there are any.

## Marked links

To see in your statistics who came from these files, add a mark to the links:

```js
llms: {
  query: { utm_source: 'llms-txt' },
  fullQuery: { utm_source: 'llms-full-txt' },
},
```

`query` is for the links in `llms.txt`, and `fullQuery` for those in
`llms-full.txt`. The links of `llms.links` are marked too when they start with a `/`.

## Languages

List the languages to read, by the codes Drupal has for them. Druxt reads the
prefix of each from Drupal:

```js
seo: {
  languages: ['en', 'es']
}
```

Each item is written once for each language it's translated to. `llms.txt` has
the first language in its sections, and the others at the end. Leave the option
out for a site in one language.

## What Drupal is asked for

The module asks Drupal's JSON:API for `content` as a visitor who isn't signed
in. It never sends the headers in `druxt.axios`, so content that only some
people may see can't reach a public file. It asks for published nodes only.

The build stops where Drupal doesn't answer in 30 seconds, or refuses.

## A site that runs

With `nuxt start`, the files are made from Drupal when they're asked for, so a new
post is in them without a build. They're kept for `maxAge` seconds, which is 300
by default. If Drupal can't be read, a visitor gets the last good ones.

The server can't tell which pages exist, so its sitemap has the front pages, the
pages of `content` and `documents`, and the ones in `sitemap.paths`:

```js
sitemap: { paths: ['/contact', '/shops'] },
```

It can't tell which pages ask for `noindex` either. Put those in
`sitemap.exclude`, or leave them out with `document`.

A site with a server of its own, in front of Nuxt or without it, can use the same
files:

```js
const { createFiles } = require('@druxt-contrib/seo/server')

const files = createFiles(seo, {
  baseUrl: 'https://drupal.example.com',
  render: async (path, context) => {
    const { html, error, redirected } = await nuxt.renderRoute(path, context)
    return error || redirected ? undefined : html
  },
})

app.use(files.handle)
```

`seo` has the options of `druxt.seo`. `render` gives the HTML of a page, and only
[share cards](cards.md) need it. The Nuxt site has to have the module too, since
it holds the design. `files.build('llms.txt')` gives the text of one
file, and `files.close()` ends the process that draws.

## A file of your own

A file with the same name in the site's `static/` folder is kept, and the build
says so.
