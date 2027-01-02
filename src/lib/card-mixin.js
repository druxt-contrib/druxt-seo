/**
 * The props of a DruxtSeoCard wrapper component.
 *
 * @example @lang js
 * import { DruxtSeoCardMixin } from '@druxt-contrib/seo'
 * export default {
 *   mixins: [DruxtSeoCardMixin],
 *   druxt: { query: { fields: ['field_price'] } },
 * }
 */
const DruxtSeoCardMixin = {
  props: {
    /** The page's `title`, `description`, `label`, `path`, `url`, `document`. */
    page: { type: Object, required: true },
    /** The page's entity from Drupal, if it has one. */
    entity: { type: Object, default: undefined },
    /** What came with the entity, for the wrapper's `query.include`. */
    included: { type: Array, default: () => [] },
    /** The site's `name`, `url` and `host`. */
    site: { type: Object, default: () => ({}) },
    /** The colors in `druxt.seo.cards`. */
    colors: { type: Object, default: () => ({}) },
    /** The logo in `druxt.seo.cards`. */
    logo: { type: String, default: undefined },
  },
}

module.exports = { DruxtSeoCardMixin }
