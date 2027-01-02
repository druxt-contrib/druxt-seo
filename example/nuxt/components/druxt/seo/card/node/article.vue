<template>
  <div
    :style="{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      width: '100%',
      padding: '80px',
      backgroundColor: colors.accent,
      color: colors.background,
    }"
  >
    <p style="margin: 0; font-size: 32px">Posted on {{ date }}</p>
    <h1 style="margin: 24px 0; font-size: 84px; font-weight: 700">
      {{ page.title }}
    </h1>
    <p style="margin: 0; font-size: 34px">{{ page.description }}</p>
  </div>
</template>

<script>
import { DruxtSeoCardMixin } from '@druxt-contrib/seo'

/** The share card of a post. Every other page has the module's own. */
export default {
  name: 'DruxtSeoCardNodeArticle',

  mixins: [DruxtSeoCardMixin],

  computed: {
    date: ({ entity }) => entity.attributes.created.slice(0, 10),
  },

  // What to load for the card.
  druxt: { query: { fields: ['created'] } },
}
</script>
