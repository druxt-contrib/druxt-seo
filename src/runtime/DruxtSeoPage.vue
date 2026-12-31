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
    const { label, isHomePath } = this.route || {}
    if (!isHomePath) return this.$druxtSeo.head({ title: label })

    // Drupal's path for the front page is not where visitors find it. Druxt
    // names the language of a route that has a prefix.
    const { path, meta } = this.$route
    return this.$druxtSeo.head({
      path: meta.langcode ? `/${path.split('/')[1]}` : '/',
    })
  },
}
</script>
