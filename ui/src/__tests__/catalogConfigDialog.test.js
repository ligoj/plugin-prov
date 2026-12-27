import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import i18nPlugin, { mergeMessages } from '@/plugins/i18n.js'
import { pluginRegistry } from '@ligoj/host'
import CatalogConfigDialog from '../views/CatalogConfigDialog.vue'
import enMessages from '../i18n/en.js'

const vuetify = createVuetify({ components, directives })

function jsonResponse(body) {
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: (k) => (k === 'content-type' ? 'application/json' : null) },
    json: () => Promise.resolve(body),
  })
}

const CATALOG = { node: { id: 'service:prov:aws', name: 'AWS' } }
// ProvLocation objects, as returned by the configuration endpoint
const IRELAND = { name: 'eu-west-1', countryA2: 'IE', countryM49: 372, continentM49: 150 }
const PARIS = { name: 'eu-west-3', countryA2: 'FR', countryM49: 250, continentM49: 150 }

// Mounted on <body> (the dialog content is teleported), unmounted after each test so overlays don't stack
let wrapper = null
function mountDialog() {
  wrapper = mount(CatalogConfigDialog, {
    props: { modelValue: true, catalog: CATALOG },
    global: { plugins: [vuetify, i18nPlugin] },
    attachTo: document.body,
  })
  return wrapper
}

describe('<CatalogConfigDialog>', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mergeMessages(enMessages, 'en')
  })
  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
  })

  it('loads the configuration and renders the common patterns and provider properties', async () => {
    globalThis.fetch = vi.fn(() => jsonResponse({
      defaultLocation: 'eu-west-1',
      locations: [IRELAND, PARIS],
      properties: { 'service:prov:aws:regions': 'eu-.*' },
    }))
    // Provider plugin contribution
    vi.spyOn(pluginRegistry, 'get').mockReturnValue({
      feature: (action) => {
        if (action === 'catalogConfiguration') {
          return [{ name: 'service:prov:aws:aws-prices-url', key: 'awsPricesUrl', type: 'string', default: 'https://x' }]
        }
        throw new Error('no feature "' + action + '"')
      },
    })

    mountDialog()
    await flushPromises()

    const [url] = globalThis.fetch.mock.calls[0]
    expect(url).toContain('rest/service/prov/catalog/service%3Aprov%3Aaws/configuration')
    expect(url).toContain('names=service%3Aprov%3Aaws%3Aregions')
    expect(url).toContain('names=service%3Aprov%3Aaws%3Aaws-prices-url')

    const overlay = document.body.textContent
    expect(overlay).toContain('Default location')
    expect(overlay).toContain('Enabled regions')
    expect(overlay).toContain('Enabled database engines')
    // Provider-specific label resolved from the NLS convention key, falling back to the name
    expect(overlay).toContain('service:prov:aws:aws-prices-url')
  })

  it('renders the default location with its country flag and localized name', async () => {
    globalThis.fetch = vi.fn(() => jsonResponse({ defaultLocation: 'eu-west-1', locations: [IRELAND, PARIS], properties: {} }))
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)

    mountDialog()
    await flushPromises()

    const selected = document.querySelector('.vmodal-body .loc-label')
    expect(selected).not.toBeNull()
    expect(selected.querySelector('.loc-flag').textContent).toBe('🇮🇪')
    expect(selected.textContent).toContain('Ireland')
    // The help tooltip icon of the location field is kept
    expect(document.querySelector('.vmodal-body .mdi-help-circle-outline')).not.toBeNull()
  })

  it('renders Cancel and Save buttons in the dialog footer', async () => {
    globalThis.fetch = vi.fn(() => jsonResponse({ defaultLocation: null, locations: [IRELAND], properties: {} }))
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)

    mountDialog()
    await flushPromises()

    const buttons = [...document.querySelectorAll('.vmodal-foot button')]
    const labels = buttons.map((b) => b.textContent.trim())
    expect(labels).toEqual(['Cancel', 'Save'])

    // Cancel closes the dialog without saving
    buttons[0].click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(globalThis.fetch.mock.calls.some(([, o]) => o?.method === 'PUT')).toBe(false)
  })

  it('saves from the footer Save button', async () => {
    const calls = []
    globalThis.fetch = vi.fn((url, options = {}) => {
      calls.push({ url, options })
      if ((options.method || 'GET') === 'PUT') {
        return Promise.resolve({ ok: true, status: 204, headers: { get: () => null }, text: () => Promise.resolve('') })
      }
      return jsonResponse({ defaultLocation: 'eu-west-1', locations: [IRELAND], properties: {} })
    })
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)

    mountDialog()
    await flushPromises()
    document.querySelectorAll('.vmodal-foot button')[1].click()
    await flushPromises()

    const put = calls.find((c) => (c.options.method || 'GET') === 'PUT')
    expect(put).toBeTruthy()
    expect(JSON.parse(put.options.body).defaultLocation).toBe('eu-west-1')
    expect(wrapper.emitted('saved')).toHaveLength(1)
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('saves the default location and all rendered properties', async () => {
    const calls = []
    globalThis.fetch = vi.fn((url, options = {}) => {
      calls.push({ url, options })
      if ((options.method || 'GET') === 'PUT') {
        return Promise.resolve({ ok: true, status: 204, headers: { get: () => null }, text: () => Promise.resolve('') })
      }
      return jsonResponse({ defaultLocation: null, locations: [IRELAND], properties: {} })
    })
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)

    mountDialog()
    await flushPromises()
    wrapper.vm.form.defaultLocation = 'eu-west-1'
    wrapper.vm.form.properties['service:prov:aws:regions'] = 'eu-.*'
    await wrapper.vm.save()

    const put = calls.find((c) => (c.options.method || 'GET') === 'PUT')
    expect(put).toBeTruthy()
    const body = JSON.parse(put.options.body)
    expect(body.node).toBe('service:prov:aws')
    expect(body.defaultLocation).toBe('eu-west-1')
    expect(body.properties['service:prov:aws:regions']).toBe('eu-.*')
    // Untouched properties are sent blank so the backend deletes them
    expect(body.properties['service:prov:aws:os']).toBe('')
  })

  it('asks on the close button before discarding a changed configuration, the loaded one being no change', async () => {
    globalThis.fetch = vi.fn(() => jsonResponse({ defaultLocation: 'eu-west-1', locations: [IRELAND, PARIS], properties: {} }))
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)
    mountDialog()
    await flushPromises()

    wrapper.vm.form.defaultLocation = 'eu-west-3'
    await flushPromises()
    document.querySelector('.vmodal-head .x').click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(document.querySelector('.vconfirm')).not.toBeNull()
  })

  it('discards a changed configuration at once on Cancel', async () => {
    globalThis.fetch = vi.fn(() => jsonResponse({ defaultLocation: 'eu-west-1', locations: [IRELAND, PARIS], properties: {} }))
    vi.spyOn(pluginRegistry, 'get').mockReturnValue(null)
    mountDialog()
    await flushPromises()

    wrapper.vm.form.defaultLocation = 'eu-west-3'
    await flushPromises()
    ;[...document.querySelectorAll('.vmodal-foot button')].find((b) => b.textContent.includes('Cancel')).click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(document.querySelector('.vconfirm')).toBeNull()
  })
})
