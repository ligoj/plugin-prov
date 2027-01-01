import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import i18nPlugin, { mergeMessages } from '@/plugins/i18n.js'
import CurrencyListView from '../views/CurrencyListView.vue'
import enMessages from '../i18n/en.js'

const vuetify = createVuetify({ components, directives })

/** The sorted property and the order of the last requested page. */
function lastSort() {
  const query = new URL(globalThis.fetch.mock.calls.at(-1)[0], 'http://localhost').searchParams
  return [query.get('sidx'), query.get('sord')]
}

describe('<CurrencyListView>', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mergeMessages(enMessages, 'en')
    globalThis.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: (k) => (k === 'content-type' ? 'application/json' : null) },
      json: () => Promise.resolve({ recordsTotal: 1, recordsFiltered: 1, data: [{ id: 1, name: 'EUR', unit: '€', rate: 1, nbQuotes: 2 }] }),
    }))
  })
  afterEach(() => vi.restoreAllMocks())

  it('sorts once from the icon of the quotes header', async () => {
    const wrapper = mount(CurrencyListView, { global: { plugins: [vuetify, i18nPlugin] }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.text()).toContain('EUR')
    const icon = wrapper.find('.currency-quotes-header .v-icon')
    await icon.trigger('click')
    await flushPromises()
    expect(lastSort()).toEqual(['nbQuotes', 'asc'])
    await icon.trigger('click')
    await flushPromises()
    expect(lastSort()).toEqual(['nbQuotes', 'desc'])
    wrapper.unmount()
  })
})
