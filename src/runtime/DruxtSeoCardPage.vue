<template>
  <div id="druxt-seo-card">
    <DruxtSeoCard v-bind="card" />
  </div>
</template>

<script>
import DruxtSeoCard from './DruxtSeoCard.vue'

/** The page that a card is drawn from, which only the module can open. */
export default {
  components: { DruxtSeoCard },
  layout: 'druxt-seo-card',
  validate: ({ ssrContext }) => !!(ssrContext || {}).druxtSeoCard,
  asyncData: ({ ssrContext }) => ({ card: ssrContext.druxtSeoCard }),
}
</script>
