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
| `design`  | the module's  | [A file that draws the card](#a-design-of-your-own)         |
| `version` | none          | Change it to give every card a new address                  |

The label over the title comes from [`sections`](heads.md#sections).

## A design of your own

`design` is the path of a file that returns the card, as
[Satori's elements](https://github.com/vercel/satori#overview):

```js
// assets/card.js
module.exports = (page, { site, colors, logo }) => ({
  type: 'div',
  props: {
    style: {
      display: 'flex',
      width: 1200,
      height: 630,
      padding: 80,
      background: colors.background,
      color: colors.text,
      fontSize: 72,
    },
    children: `${page.title}, from ${site.name}`,
  },
})
```

```js
cards: { design: '~/assets/card.js' },
```

| Field of `page` | Description                                                         |
| --------------- | ------------------------------------------------------------------- |
| `title`         | The title on the card                                               |
| `description`   | The description of the page                                         |
| `label`         | The label of its section                                            |
| `path`, `url`   | Where it is                                                         |
| `document`      | What [`content` or `documents`](files.md#content-entries) has on it |

A design can use anything that the document has, such as a price. Give the same
facts to the page's head in `card`, so that the address of the picture changes
with them:

```js
this.$druxtSeo.head({ title, card: [price] })
```

Node loads this file as it is, without the site's Babel or aliases. Change
`version` when a file that the design loads has changed.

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

A picture of your own at the same path in `static/og` is used in place of a
drawn one.
