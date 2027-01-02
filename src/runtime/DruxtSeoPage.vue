<script>
import DruxtRouter from 'druxt-router/dist/components/DruxtRouter.vue'

/**
 * Druxt's own page for each path in Drupal, with a head for the frontend. The
 * router's head has a canonical link to Drupal's host.
 */
export default {
  // Druxt finds a page's wrapper components by the router's name.
  name: 'DruxtRouter',

  extends: DruxtRouter,

  head() {
    const { error, label, isHomePath } = this.route || {}
    if (error) return this.$druxtSeo.head({ robots: 'noindex' })
    // Metatag can have another title for it.
    if (!isHomePath) return this.$druxtSeo.head({ fallback: { title: label } })

    // Drupal's path for the front page is not where visitors find it. Druxt
    // names the language of a route that has a prefix, and the root of a site
    // shows its first language, which can have one as well.
    const { path, meta } = this.$route
    const prefix = meta.langcode
      ? path.split('/')[1]
      : this.$druxt.urlPrefix(this.$config.druxtSeo.language)
    return this.$druxtSeo.head({ path: `/${prefix}` })
  },
}
</script>
