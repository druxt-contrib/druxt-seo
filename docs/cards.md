# Share cards

- [Turn them on](#turn-them-on)
- [Settings](#settings)
- [A design of your own](#a-design-of-your-own)
- [Other alphabets](#other-alphabets)
- [Pages with a picture](#pages-with-a-picture)
- [How they reach a visitor](#how-they-reach-a-visitor)

A share card is the picture that a chat or a social site shows with a link. The
module can draw one for each page, with the page's own title and description.

## Turn them on

Satori and Resvg do the drawing. They are large, so a site adds them itself:

```sh
npm install satori@0.33.4 @resvg/resvg-js
```

Later releases of Satori don't start on Node 16.

```js
druxt: {
  seo: {
    cards: true,
  },
},
```

Each page's `og:image` is now a picture of its own, such as
`https://example.com/og/tea/green.png?v=1x2y3z`.

## Settings

Use an object in place of `true` to change them:

```js
cards: {
  logo: '~/assets/logo.svg',
  colors: { accent: '#0b7a4b', background: '#fff', text: '#1a1a1a' },
},
```

| Setting   | Default       | Description                                                 |
| --------- | ------------- | ----------------------------------------------------------- |
| `logo`    | none          | An SVG, PNG or JPEG file, drawn beside the name of the site |
| `colors`  | dark on white | The `accent`, `background` and `text`                       |
| `fonts`   | Source Sans 3 | [Fonts of your own](#other-alphabets)                       |
| `version` | none          | Change it to give every card a new address                  |

The label over the title comes from [`sections`](heads.md#sections).

## A design of your own

A card is a Druxt module, `DruxtSeoCard`. Theme it with a wrapper component, as
you do for an entity:

```vue
<!-- components/druxt/seo/card/node/article.vue -->
<template>
  <div
    :style="{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      padding: '80px',
      background: colors.background,
      color: colors.text,
    }"
  >
    <h1 style="font-size: 72px">{{ page.title }}</h1>
    <p style="font-size: 36px">{{ entity.attributes.field_price }}</p>
  </div>
</template>

<script>
import { DruxtSeoCardMixin } from '@druxt-contrib/seo'

export default {
  mixins: [DruxtSeoCardMixin],
  druxt: { query: { fields: ['field_price'] } },
}
</script>
```

Druxt takes the first of these that the site has:

| File in `components/druxt/seo/card/` | Used for                                                     |
| ------------------------------------ | ------------------------------------------------------------ |
| `node/article.vue`                   | A page of one type, here `node--article`                     |
| `default.vue`                        | Every other page, also one that isn't in Drupal              |
| none                                 | The module's own design, with your `colors`, `logo`, `fonts` |

The mixin gives the wrapper its props:

| Prop       | Description                                                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `page`     | `title`, `description`, `label`, `path`, `url`, and the `document` that [`content` or `documents`](files.md#content-entries) has, without its text |
| `entity`   | The page's entity in Drupal. A page of your own has none                                                                                           |
| `included` | The resources that `druxt.query.include` asks for                                                                                                  |
| `site`     | `name`, `url` and `host`                                                                                                                           |
| `colors`   | The colors in the settings                                                                                                                         |
| `logo`     | The logo in the settings, for the `src` of an `<img>`                                                                                              |

### Styles and pictures

A card is drawn by Satori and not by a browser, so it knows
[a part of CSS](https://github.com/vercel/satori#css):

- Styles go in `style`. A `<style>` block has no effect.
- Classes are read as Tailwind's own, without your theme.
- Layout is flexbox. An element with others in it is a column, or a row for
  words, unless it says something else.
- Pictures can be PNG, JPEG, GIF or SVG. They come from `static/`, the site's
  build, Drupal or a full address. One that can't be read is left out, with a
  warning.

### See it while you work

Run `nuxt dev` and open `http://localhost:3000/og/tea/green.png`, for the page
`/tea/green`. Reload it after each change.

### Changes and addresses

A card has a new address when its title, description or label changes, and when
one of the wrappers does. For anything else that it shows, such as a price, give
the page's head the same facts:

```js
this.$druxtSeo.head({ title, card: [price] })
```

A server keeps a card that it has drawn, and draws it again when the page's
`document` changes. It looks for a change every `maxAge` seconds, which is also
how long browsers and other sites may keep their copy.

Change `version` in the settings when another file that a wrapper uses has
changed.

## Other alphabets

The font that comes with the module has Latin, Greek and Cyrillic letters. The
build names any others it meets. Add a font that has them, as a TTF, OTF or WOFF
file:

```js
cards: {
  fonts: [
    { path: '~/assets/NotoSansJP-Regular.ttf', name: 'Noto Sans JP', weight: 400 },
    { path: '~/assets/NotoSansJP-Bold.ttf', name: 'Noto Sans JP', weight: 700 },
  ],
},
```

## Pages with a picture

A page that gives its own `image` keeps it, and has no card drawn. A page with
`noindex` has the site's `card`.

## How they reach a visitor

`nuxt generate` writes a PNG for each page to `dist/og`. A site that runs draws
a card the first time it's asked for, and then keeps the last 200.

The end of a card's address changes when the card does. The services that keep a
copy see a new picture, and fetch it.

The module draws from a page of its own in the site, at `/_druxt-seo/card/`.
Visitors get a 404 there. Middleware that sends visitors elsewhere, such as to
sign in, has to let that path through.

A picture of your own at the same path in `static/og` is used in place of a
drawn one.
