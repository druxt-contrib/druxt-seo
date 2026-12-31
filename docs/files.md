# Files

- [sitemap.xml](#sitemapxml)
- [robots.txt](#robotstxt)
- [llms.txt and llms-full.txt](#llmstxt-and-llms-fulltxt)
- [Content entries](#content-entries)
- [Languages](#languages)
- [What Drupal is asked for](#what-drupal-is-asked-for)
- [A file of your own](#a-file-of-your-own)

`nuxt generate` writes these to the root of the site when the last page is
done.

## sitemap.xml

It lists each page that:

- was generated without an error
- has a canonical link to its own address
- doesn't ask to stay out of search with `noindex`
- isn't in `sitemap.exclude`

A second address for a page, such as `/node/1`, has the canonical link of the
first, so it's left out. There is no `lastmod`, since a build writes every page
again and has no true date to give.

## robots.txt

It lets search engines read the whole site, apart from the paths in
`robots.disallow`, and names the sitemap. Search engines read it from the root
of a host, so a site in a folder needs its own way to serve it.

## llms.txt and llms-full.txt

[`llms.txt`](https://llmstxt.org) is an index of the site for assistants, and
`llms-full.txt` has the text itself. Both are made from `content`, and a site
without that option has neither.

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

Both files list the pages that are in the sitemap. The build names each item it
leaves out because its page failed, redirects or isn't in the sitemap.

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

## A file of your own

A file with the same name in the site's `static/` folder is kept, and the build
says so.
