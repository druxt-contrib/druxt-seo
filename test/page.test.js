import { createLocalVue, shallowMount } from '@vue/test-utils'
import { DruxtClient } from 'druxt'
import DruxtSeoPage from '../src/runtime/DruxtSeoPage.vue'
import { createSeo } from '../src/lib/head'
import { resolveOptions } from '../src/options'

const localVue = createLocalVue()

/** The head of a page that Druxt resolved to `value`. */
const headOf = (path, value, langcode, language) => {
  const options = resolveOptions({
    siteUrl: 'https://a.test',
    name: 'Shop',
    title: 'Tea by post',
  })
  const $route = { path, fullPath: path, meta: langcode ? { langcode } : {} }
  const { vm } = shallowMount(DruxtSeoPage, {
    localVue,
    propsData: { value },
    mocks: {
      $route,
      $config: { druxtSeo: { language } },
      $druxt: new DruxtClient('https://drupal.test', {
        prefixes: { en: 'en', de: '' },
      }),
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
  const robots = head.meta.find(({ name }) => name === 'robots')
  return {
    title: head.title,
    canonical: head.link[0].href,
    ...(robots ? { robots: robots.content } : {}),
  }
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

test("a page's title from Drupal gives way to its Metatag", () => {
  const head = jest.fn()
  const call = (route) => {
    DruxtSeoPage.head.call({ route, $druxtSeo: { head }, $route: {} })
    return head.mock.calls.pop()[0]
  }
  expect(call({ label: 'Tea' })).toEqual({ fallback: { title: 'Tea' } })
})

test('the front page of a language has the address of the language', () => {
  const route = { label: 'Inicio', isHomePath: true }
  expect(headOf('/es/node', route, 'es').canonical).toBe('https://a.test/es')
})

test('the root of a site has the address of its first language', () => {
  const route = { label: 'Home', isHomePath: true }
  const root = (language) => headOf('/', route, undefined, language).canonical
  expect(root('en')).toBe('https://a.test/en')
  // A language with no prefix in Drupal.
  expect(root('de')).toBe('https://a.test/')
})

test('a page that is still loading has a head', () => {
  expect(headOf('/tea', undefined)).toEqual({
    title: 'Tea by post',
    canonical: 'https://a.test/tea',
  })
})

test('a page that Drupal does not have asks not to be in search', () => {
  // Druxt shows its error here where the site turns the router's middleware off.
  const route = { error: { statusCode: 404 } }
  expect(headOf('/typo', route)).toMatchObject({ robots: 'noindex' })
})

test("keeps the router's name, which Druxt finds wrappers by", () => {
  expect(DruxtSeoPage.name).toBe('DruxtRouter')
})
