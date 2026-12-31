/** The size of a title by its length, since nothing here can measure text. */
const titleSize = ({ length }) => {
  if (length <= 28) return 84
  if (length <= 56) return 68
  return 52
}

const box = (style, children) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
})

/** Text that ends with an ellipsis after so many lines. */
const text = (children, lines, style) => ({
  type: 'div',
  props: {
    style: { display: 'block', lineClamp: lines, ...style },
    children,
  },
})

/**
 * The card that a site has without a design of its own: the section, the title
 * and the description, over the logo and the name of the site.
 *
 * A site's design has the same shape. It returns elements as React has them:
 * https://github.com/vercel/satori#overview
 *
 * @param {object} page - The page: `title`, `description`, `path`, `url`,
 *   `label` and maybe `document`.
 * @param {object} settings - The site's `colors`, `logo`, `font`, and `site`
 *   with its `name`, `url` and `host`.
 * @returns {object} The card.
 */
module.exports = (page, { site, colors, logo, font }) => {
  const { title, description, label } = page
  const { accent, background, text: ink } = colors
  return box(
    {
      flexDirection: 'column',
      width: 1200,
      height: 630,
      backgroundColor: background,
      borderTop: `16px solid ${accent}`,
      color: ink,
      fontFamily: font,
      padding: '64px 80px 56px',
    },
    [
      box(
        {
          flexDirection: 'column',
          flexGrow: 1,
          justifyContent: 'center',
        },
        [
          label &&
            text(label, 1, {
              color: accent,
              fontSize: 32,
              fontWeight: 700,
              marginBottom: 20,
            }),
          text(title, 3, {
            fontSize: titleSize(title),
            fontWeight: 700,
            letterSpacing: '-0.02em',
            lineHeight: 1.1,
            wordBreak: 'break-word',
          }),
          description &&
            text(description, 2, {
              fontSize: 34,
              lineHeight: 1.4,
              marginTop: 28,
              opacity: 0.75,
            }),
        ].filter(Boolean)
      ),
      box(
        { alignItems: 'center', fontSize: 30 },
        [
          logo && {
            type: 'img',
            props: { src: logo, style: { height: 56, marginRight: 24 } },
          },
          text(site.name, 1, { fontWeight: 700, flexGrow: 1 }),
          text(site.host, 1, { opacity: 0.75 }),
        ].filter(Boolean)
      ),
    ]
  )
}
