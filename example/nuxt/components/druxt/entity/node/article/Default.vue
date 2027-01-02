<template>
  <article>
    <h1>{{ entity.attributes.title }}</h1>
    <!-- The rest of the fields, as Druxt renders them. -->
    <slot />
  </article>
</template>

<script>
import { DruxtEntityMixin } from 'druxt-entity'

export default {
  name: 'DruxtEntityNodeArticleDefault',

  mixins: [DruxtEntityMixin],

  head() {
    const { title, created, body } = this.entity.attributes
    return this.$druxtSeo.head({
      type: 'article',
      // For a post that has nothing of its own in Drupal's Metatag.
      fallback: {
        title,
        description: this.$druxtSeo.describe((body || {}).summary),
      },
      graphs: [
        {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: title,
          datePublished: created,
        },
      ],
    })
  },
}
</script>
