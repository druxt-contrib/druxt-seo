<script>
import { DrupalJsonApiParams } from 'drupal-jsonapi-params'
import DruxtModule from 'druxt/dist/components/DruxtModule.vue'

/** The size of a title by its length, since nothing here can measure text. */
const titleSize = ({ length }) => {
  if (length <= 14) return '132px'
  if (length <= 28) return '104px'
  return length <= 56 ? '76px' : '60px'
}

/** An error in an answer, such as from Drupal being away. */
const check = ({ error }) => {
  if (error && !(error.statusCode < 500)) throw new Error(error.message)
}

/**
 * The share card of a page, which the module draws as a picture.
 *
 * A wrapper component themes it for a type of content, such as
 * `DruxtSeoCardNodeArticle`, or for every page with `DruxtSeoCardDefault`.
 *
 * @example <caption>DruxtSeoCard Wrapper component boilerplate</caption> @lang vue
 * <template>
 *   <div style="width: 100%; padding: 80px; font-size: 72px">
 *     {{ page.title }}
 *   </div>
 * </template>
 *
 * <script>
 * import { DruxtSeoCardMixin } from '@druxt-contrib/seo'
 * export default {
 *   mixins: [DruxtSeoCardMixin]
 * }
 */
export default {
  name: 'DruxtSeoCard',

  extends: DruxtModule,

  props: {
    /** What the page says of itself: its `title`, `description`, `path`… */
    page: { type: Object, required: true },
    /** The site's `name`, `url` and `host`. */
    site: { type: Object, required: true },
    /** The `accent`, `background` and `text` colors. */
    colors: { type: Object, required: true },
    /** The site's logo, as the address of a picture. */
    logo: { type: String, default: undefined },
  },

  data: () => ({ entity: undefined, included: [], type: undefined }),

  computed: {
    /** The language of the page that the card is for. */
    lang: ({ langcode, page, $router }) =>
      langcode || ($router.resolve(page.path).route.meta || {}).langcode,
  },

  methods: {
    /** No card is better than one with an error on it. */
    error(error) {
      throw error
    },
  },

  druxt: {
    componentOptions: ({ type }) => [...(type ? [[type]] : []), ['default']],

    /** Finds what Drupal has at the page's path, if anything. */
    async fetchConfig() {
      const route = await this.$store.dispatch(
        'druxtRouter/getRoute',
        this.page.path
      )
      check(route)
      this.resource = route.props || {}
      if (this.resource.uuid) this.type = this.resource.type
    },

    /** Loads the page's entity, for a wrapper that can show it. */
    async fetchData({ query = {} }) {
      const isThemed = this.getModuleComponents().some(({ global }) => global)
      if (!this.type || !isThemed) return
      const params = new DrupalJsonApiParams()
      if (query.include) params.addInclude(query.include)
      if (query.fields) params.addFields(this.type, query.fields)
      const answer = await this.$store.dispatch('druxt/getResource', {
        type: this.type,
        id: this.resource.uuid,
        prefix: this.lang,
        query: params,
      })
      // The page has an entity, so a wrapper that is drawn without it is wrong.
      if (answer.error) throw new Error(answer.error.message)
      this.entity = answer.data
      this.included = answer.included || []
    },

    propsData: ({ page, site, colors, logo, entity, included }) => ({
      page,
      site,
      colors,
      logo,
      entity,
      included,
    }),

    /** The card of a site without a wrapper. */
    slots(h) {
      const { page, site, colors, logo } = this
      const line = (text, count, style) =>
        h(
          'div',
          { style: { display: 'block', lineClamp: `${count}`, ...style } },
          [text]
        )
      const box = (style, children) => h('div', { style }, children)
      const ends = { display: 'flex', justifyContent: 'space-between' }
      return {
        default: () =>
          box(
            {
              display: 'flex',
              width: '1200px',
              height: '630px',
              backgroundColor: colors.background,
              color: colors.text,
            },
            [
              box(
                {
                  ...ends,
                  flexDirection: 'column',
                  width: '1160px',
                  padding: '64px 64px 52px 72px',
                },
                [
                  // Empty without a label, and still keeps the others down.
                  box({ display: 'flex', minHeight: '60px' }, [
                    page.label &&
                      line(page.label, 1, {
                        backgroundColor: colors.accent,
                        color: colors.background,
                        fontSize: '30px',
                        fontWeight: '700',
                        lineHeight: '1',
                        padding: '14px 22px 16px',
                      }),
                  ]),
                  box({ display: 'flex', flexDirection: 'column' }, [
                    line(page.title, 3, {
                      fontSize: titleSize(page.title),
                      fontWeight: '700',
                      letterSpacing: '-0.025em',
                      lineHeight: '1.05',
                      wordBreak: 'break-word',
                    }),
                    page.description &&
                      line(page.description, 2, {
                        fontSize: '34px',
                        lineHeight: '1.35',
                        marginTop: '22px',
                        opacity: '0.75',
                      }),
                  ]),
                  box(
                    {
                      display: 'flex',
                      alignItems: 'center',
                      borderTop: `3px solid ${colors.text}`,
                      fontSize: '30px',
                      paddingTop: '22px',
                    },
                    [
                      logo &&
                        h('img', {
                          attrs: { src: logo },
                          style: { height: '48px', marginRight: '20px' },
                        }),
                      line(site.name, 1, { fontWeight: '700', flexGrow: '1' }),
                      line(site.host, 1, { opacity: '0.75' }),
                    ]
                  ),
                ]
              ),
              box({ backgroundColor: colors.accent, width: '40px' }),
            ]
          ),
      }
    },

    template: {
      debug: 'page',
      mixins: { DruxtSeoCardMixin: '@druxt-contrib/seo' },
    },
  },

  render(h) {
    // A wrapper without its data would be drawn half empty.
    const { error } = this.$fetchState
    if (error) throw new Error(error.message)
    return DruxtModule.render.call(this, h)
  },
}
</script>
