import { createLocalVue, shallowMount } from '@vue/test-utils'
import DruxtSeoPage from '../src/runtime/DruxtSeoPage.vue'
import { createSeo } from '../src/lib/head'
import { resolveOptions } from '../src/options'

const localVue = createLocalVue()

/** The head of a page that Druxt resolved to `value`. */
const headOf = (path, value, languages = []) => {
  const options = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'Shop',
    title: 'Tea by post',
    languages,
  })
  const $route = { path, fullPath: path, meta: {} }
  const { vm } = shallowMount(DruxtSeoPage, {
    localVue,
    propsData: { value },
    mocks: {
      $route,
      $fetchState: { pending: true },
      $store: {
        state: { druxtRouter: { routes: {} } },
        getters: {},
        dispatch: jest.fn(),
      },
      $druxtSeo: createSeo(options, { app: { router: { app: { $route } } } }),
    },
  })
  const head = vm.$options.head.call(vm)
  return { title: head.title, canonical: head.link[0].href }
}

test("a page has its route's title and its own address", () => {
  // Drupal's own canonical link names Drupal's host.
  const route = { label: 'Tea', canonical: 'https://drupal.test/blog/tea' }
  expect(headOf('/blog/tea', route)).toEqual({
    title: 'Tea',
    canonical: 'https://a.test/blog/tea',
  })
})

test("the front page has the site's title and address", () => {
  const route = { label: 'Front page', isHomePath: true }
  const home = { title: 'Tea by post', canonical: 'https://a.test/' }
  expect(headOf('/', route)).toEqual(home)
  expect(headOf('/frontpage', route)).toEqual(home)
})

test('the front page of a language has the address of the language', () => {
  const route = { label: 'Inicio', isHomePath: true }
  expect(headOf('/es/node', route, ['en', 'es']).canonical).toBe(
    'https://a.test/es'
  )
})

test('a page that is still loading has a head', () => {
  expect(headOf('/tea', undefined)).toEqual({
    title: 'Tea by post',
    canonical: 'https://a.test/tea',
  })
})

test("keeps the router's name, which Druxt finds wrappers by", () => {
  expect(DruxtSeoPage.name).toBe('DruxtRouter')
})
