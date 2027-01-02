import { createLocalVue, mount } from '@vue/test-utils'
import { DruxtSeoCardMixin } from '../src/lib/card-mixin'
import DruxtSeoCard from '../src/runtime/DruxtSeoCard.vue'
import DruxtSeoCardPage from '../src/runtime/DruxtSeoCardPage.vue'

const page = {
  path: '/tea',
  title: 'Tea',
  description: 'Hot.',
  label: 'Blog',
  url: 'https://a.test/tea',
}
const site = {
  page,
  site: { name: 'Shop', url: 'https://a.test', host: 'a.test' },
  colors: { accent: '#c00', background: '#fff', text: '#111' },
}
const tea = {
  type: 'node--article',
  id: 'a',
  attributes: { field_price: '$4' },
}
const teaRoute = { props: { type: 'node--article', uuid: 'a' } }

/** The card of a page, once its data is there. */
const show = async ({ route = {}, wrappers = {}, resource, ...props } = {}) => {
  const localVue = createLocalVue()
  for (const name in wrappers) localVue.component(name, wrappers[name])
  const dispatch = jest.fn(async (action) =>
    action === 'druxtRouter/getRoute'
      ? route
      : resource || { data: tea, included: [{ id: 'b' }] }
  )
  const wrapper = mount(DruxtSeoCard, {
    localVue,
    propsData: { ...site, ...props },
    mocks: {
      $fetchState: { pending: false },
      $nuxt: { context: {} },
      $route: { meta: {} },
      $router: {
        resolve: (path) => ({
          route: { meta: path.startsWith('/es') ? { langcode: 'es' } : {} },
        }),
      },
      $store: { dispatch, state: {}, subscribe: () => () => {} },
    },
  })
  await wrapper.vm.$options.fetch.call(wrapper.vm)
  await wrapper.vm.$nextTick()
  return { dispatch, wrapper }
}

const themed = (extra) => ({
  mixins: [DruxtSeoCardMixin],
  render(h) {
    const { page, entity, included, site } = this
    return h('b', [
      [page.title, (entity || {}).id, included.length, site.name].join('|'),
    ])
  },
  ...extra,
})

test('has a card of its own, in the colors of the site', async () => {
  const { dispatch, wrapper } = await show()
  for (const text of ['Tea', 'Hot.', 'Blog', 'Shop', 'a.test']) {
    expect(wrapper.text()).toContain(text)
  }
  // The label is the background's color on the accent.
  const label = wrapper.findAll('div').filter((div) => div.text() === 'Blog')
  expect(label.at(label.length - 1).attributes('style')).toMatch(
    /color: rgb\(255, 255, 255\).*background-color: rgb\(204, 0, 0\)|background-color: rgb\(204, 0, 0\).*color: rgb\(255, 255, 255\)/
  )
  expect(wrapper.html()).toContain('font-size: 132px')
  // Drupal isn't asked for an entity that nothing shows.
  expect(dispatch).toHaveBeenCalledTimes(1)
})

test('makes room for a long title, and leaves out what is empty', async () => {
  const sizeOf = async (length) => {
    const { wrapper } = await show({
      page: { path: '/', title: 'x'.repeat(length) },
    })
    expect(wrapper.html()).not.toContain('undefined')
    return wrapper.html().match(/font-size: (60|76|104|132)px/)[1]
  }
  expect(await sizeOf(200)).toBe('60')
  expect(await sizeOf(40)).toBe('76')
  expect(await sizeOf(20)).toBe('104')
})

test('has the logo', async () => {
  const { wrapper } = await show({ logo: 'data:image/png;base64,AA' })
  expect(wrapper.find('img').attributes('src')).toBe('data:image/png;base64,AA')
})

test("is themed by the type of the page's entity", async () => {
  const wrappers = {
    DruxtSeoCardDefault: themed(),
    DruxtSeoCardNodeArticle: themed({
      druxt: { query: { fields: ['field_price'], include: ['field_image'] } },
    }),
  }
  const { dispatch, wrapper } = await show({ route: teaRoute, wrappers })
  expect(wrapper.vm.component.is).toBe('DruxtSeoCardNodeArticle')
  expect(wrapper.vm.component.options).toEqual([
    'DruxtSeoCardNodeArticle',
    'DruxtSeoCardDefault',
  ])
  expect(wrapper.text()).toBe('Tea|a|1|Shop')
  const [action, request] = dispatch.mock.calls[1]
  expect(action).toBe('druxt/getResource')
  expect(request).toMatchObject({ type: 'node--article', id: 'a' })
  expect(request.query.getQueryObject()).toMatchObject({
    include: 'field_image',
    fields: { 'node--article': 'field_price' },
  })
})

test('is themed for a page that is not in Drupal', async () => {
  const route = { error: { statusCode: 404 } }
  const wrappers = { DruxtSeoCardDefault: themed() }
  const { wrapper } = await show({ route, wrappers })
  expect(wrapper.text()).toBe('Tea||0|Shop')
})

test('is read and themed in the language of the page', async () => {
  const { dispatch, wrapper } = await show({
    page: { ...page, path: '/es/te' },
    route: teaRoute,
    wrappers: { DruxtSeoCardNodeArticleEs: themed() },
  })
  expect(wrapper.vm.component.is).toBe('DruxtSeoCardNodeArticleEs')
  expect(dispatch.mock.calls[1][1].prefix).toBe('es')
})

test('is not drawn without what it needs from Drupal', async () => {
  const wrappers = { DruxtSeoCardDefault: themed() }
  const away = { error: { statusCode: 500, message: 'Away' } }
  await expect(show({ route: away })).rejects.toThrow('Away')
  await expect(
    show({ route: teaRoute, wrappers, resource: away })
  ).rejects.toThrow('Away')
  const gone = { error: { statusCode: 404, message: 'Gone' } }
  await expect(
    show({ route: teaRoute, wrappers, resource: gone })
  ).rejects.toThrow('Gone')
  const failed = { $fetchState: { error: { message: 'Broken' } } }
  expect(() => DruxtSeoCard.render.call(failed)).toThrow('Broken')
})

test('has a page that only the module can open', () => {
  const { asyncData, validate } = DruxtSeoCardPage
  const ssrContext = { druxtSeoCard: site }
  expect(validate({ ssrContext })).toBe(true)
  expect(validate({ ssrContext: {} })).toBe(false)
  expect(validate({})).toBe(false)
  expect(asyncData({ ssrContext })).toEqual({ card: site })
  const { element } = mount(DruxtSeoCardPage, {
    data: () => ({ card: site }),
    stubs: { DruxtSeoCard: true },
  })
  expect(element.id).toBe('druxt-seo-card')
})

test('a wrapper can be shown alone, with its page', () => {
  const { vm } = mount(themed(), { propsData: { page } })
  expect(vm.included).toEqual([])
  expect(vm.colors).toEqual({})
  expect(vm.site).toEqual({})
})
