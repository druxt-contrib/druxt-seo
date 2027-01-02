# Troubleshooting

- [The build stops](#the-build-stops)
- [Share tags](#share-tags)
- [Share cards](#share-cards)
- [The sitemap](#the-sitemap)
- [llms.txt](#llmstxt)

## The build stops

**"must be the site's full address".** Set `druxt.seo.siteUrl`, with its
`https://`.

**"Could not read".** The rest of the message has Drupal's answer. Open the
address in it as a visitor who isn't signed in:

- A 403 means that visitors can't read that type of content. Give the anonymous
  role the permission in Drupal, or take the type out of `content`.
- "Drupal has no such type" means that JSON:API has another name for it. The
  list at `/jsonapi` has them all.

## Share tags

**The canonical link has the wrong address.** Links use `siteUrl` as it was
when the site was generated, so generate it again after a change.

**A page has the site's description.** Without
[Metatag](heads.md#drupals-metatag), Drupal's title is all that the module knows
of a page. Its wrapper can [say more](heads.md#a-page-that-says-more).

**What an editor typed in Metatag doesn't show.** The page's component comes
first. Move its `title` and `description` into
[`fallback`](heads.md#drupals-metatag).

**A page has the title of something else.** Another component on it sets a
head too. Move that to the wrapper of the view mode that has a page of its own.

## Share cards

**The build asks for `satori`.** Install the two packages that
[draw them](cards.md#turn-them-on).

**The build says that a font lacks letters.** Add
[one that has them](cards.md#other-alphabets).

**A card is a 404 on a site that runs.** The server draws a card for a page that
opens without an error or a redirect, and has no picture of its own.

**A design doesn't show.** Its file has to be under `components/druxt/seo/card/`,
with the name of the [type of the page](cards.md#a-design-of-your-own).

**"The site gave no card".** Something in the site answered for the module's own
page. See [how cards reach a visitor](cards.md#how-they-reach-a-visitor).

**A build stops with "Expected `<div>`".** Satori doesn't know the `display` in
that element's style. Use `flex`.

## The sitemap

**A page is missing.** Look at the page's source. It has to have a canonical
link to its own address, and no `noindex`.

**A page in `pages/` is missing.** It has no canonical link until
[it asks for a head](heads.md#pages-of-your-own).

**It's a 503.** The server couldn't read Drupal, and has no earlier copy. Its log
says why. It asks again after 30 seconds.

**It's an old one.** The site has a `sitemap.xml` in `static/`.

## llms.txt

**An item is missing.** The build warns of each one that has no title or path.
Give it one in Drupal, or in `document`. It also names the items whose page
[isn't in the sitemap](#the-sitemap).

**The order is wrong in a translated site.** Drupal sorts by the titles and
dates of every translation together. Leave out `sort`, or sort by a field that
isn't translated.
