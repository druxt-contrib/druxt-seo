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
      title,
      description: this.$druxtSeo.describe((body || {}).summary),
      type: 'article',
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
