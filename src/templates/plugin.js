import { createSeo } from '<%= options.head %>'

export default (context, inject) =>
  inject('druxtSeo', createSeo(context.$config.druxtSeo, context))
