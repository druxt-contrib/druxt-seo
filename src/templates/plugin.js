import { createSeo } from '<%= options.head %>'

export default (context, inject) => {
  const options = context.$config.druxtSeo
  // A new design gives each card a new address.
  const cards = options.cards && `${options.cards}<%= options.design %>`
  inject('druxtSeo', createSeo({ ...options, cards }, context))
}
