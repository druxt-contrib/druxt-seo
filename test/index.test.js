const SeoModule = require('../src')

test('is a Nuxt module that names itself', () => {
  expect(typeof SeoModule).toBe('function')
  expect(SeoModule.meta.name).toBe('@druxt-contrib/seo')
})
