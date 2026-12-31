import { createSeo } from '<%= options.head %>'

const seo = <%= JSON.stringify(options.seo) %>

export default (context, inject) => inject('druxtSeo', createSeo(seo, context))
