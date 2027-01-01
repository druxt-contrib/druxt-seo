# Page heads

- [Every page](#every-page)
- [A page that says more](#a-page-that-says-more)
- [Sections](#sections)
- [Structured data](#structured-data)
- [Pages of your own](#pages-of-your-own)
- [Pages to keep out of search](#pages-to-keep-out-of-search)

## Every page

The module renders each path that Druxt's router takes, and gives it a head:

| Tag                         | From                                          |
| --------------------------- | --------------------------------------------- |
| Title                       | Drupal's title, or `title` for the front page |
| Canonical link and `og:url` | `siteUrl` and the page's path                 |
| Description                 | [Its section's](#sections), or `description`  |
| `og:title`, `twitter:title` | The title, with `name` where it isn't there   |
| `og:image`, `twitter:image` | [Its own card](cards.md), or `card`           |
| `og:type`, `og:site_name`   | `website`, and `name`                         |

A tag with nothing to say is left out. The front page of a language has the
address of the language, such as `/es`. Where every language has a prefix, `/`
has the address of the first of `languages`.

## A page that says more

Call `$druxtSeo.head()` in the `head()` of a component further down the page,
such as the wrapper of an entity. What it says replaces the tags above.

| Field         | Default              | Description                                                           |
| ------------- | -------------------- | --------------------------------------------------------------------- |
| `title`       | the site's `title`   | The title of the page                                                 |
| `description` | the site's           | Plain text, of up to about 160 characters                             |
| `shareTitle`  | made from the title  | The title on a share card                                             |
| `image`       | a card               | Its picture, as an address, a path or an object                       |
| `card`        | none                 | [More facts](cards.md#a-design-of-your-own) that its drawn card shows |
| `type`        | `website`            | Its [Open Graph type](https://ogp.me/#types)                          |
| `path`        | the path of the page | The path of its canonical link                                        |
| `robots`      | none                 | What to ask of search engines, such as `noindex`                      |
| `graphs`      | none                 | A list of [structured data](#structured-data)                         |

A post with a picture, in `components/druxt/entity/node/article/Default.vue`:

```js
head() {
  const { title, body } = this.entity.attributes
  return this.$druxtSeo.head({
    title,
    description: this.$druxtSeo.describe((body || {}).summary),
    image: this.picture,
    type: 'article',
  })
}
```

The size of a picture goes in the tags when it's known. Pass an object to say it,
with a description for people who can't see it:

```js
image: { url: '/tea.jpg', width: 1600, height: 900, alt: 'A cup of green tea' },
```

`shareTitle` in the options changes how titles read on a share card. With
`shareTitle: '%s - Example'`, a page called "Tea" is "Tea - Example".

Use the wrapper of the view mode that a page shows, which is `default` unless
the site chose another. A teaser that sets a head changes the page it's on.

Where the text is HTML, `$druxtSeo.describe()` makes a description of it. It
takes the markup out, and cuts it at a word before 160 characters:

```js
description: this.$druxtSeo.describe(body.summary || body.processed),
```

Pass each field that you want to keep. One that is left out has the site's
value, and not the one from the component above.

## Sections

A page that has no description of its own can have the one for its part of the
site:

```js
sections: [
  { path: '/guides', label: 'Guides', description: 'How to brew tea.' },
  { path: '/shops/*/menu', label: 'Menus' },
],
```

A section takes its path and all the paths below it. A `*` stands for one part of
a path. The first section that fits is used, so put the longest ones first. The
`label` is drawn on [share cards](cards.md).

## Structured data

`graphs` takes [schema.org](https://schema.org) objects and writes each as
JSON-LD. The text in them can't end the script early, whatever an editor types.
For a value that is HTML in Drupal, `$druxtSeo.text()` gives all of its words
without the markup.

```js
this.$druxtSeo.head({
  title,
  graphs: [
    {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: title,
      recipeIngredient: this.entity.attributes.field_ingredients,
      recipeInstructions: this.$druxtSeo.text(instructions.processed),
    },
  ],
})
```

A page adds to the data that the layout has, such as an `Organization`. It
replaces data of the same type.

## Pages of your own

A page in the site's `pages/` folder isn't Druxt's, so it has no head until it
asks for one. To give every page one, add this to `layouts/default.vue`:

```js
head() {
  return this.$druxtSeo.head()
}
```

## Pages to keep out of search

```js
this.$druxtSeo.head({ title: 'Your cart', robots: 'noindex' })
```

Such a page also stays out of the sitemap. Leave its path out of
`robots.disallow`: a search engine has to read the page to see the tag.
