/**
 * Guard: the plug-in stylesheets colour text with the readable `-text` token of a key colour, never the raw brand
 * colour, which fails 4.5:1 on several themes. The rule is the host's (helpers/themeColorGuard.js); the fallback keeps
 * an older host, without the token, on the brand colour.
 */
import { describe, expect, it } from 'vitest'
import { rawTextColors } from '@/__tests__/helpers/themeColorGuard.js'

const sources = import.meta.glob(['../**/*.{vue,css}', '!../__tests__/**'], { query: '?raw', import: 'default', eager: true })

describe('theme text colours', () => {
  it('finds the stylesheets', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(3)
  })

  it('has no raw key colour as text in the plug-in', () => {
    expect(rawTextColors(sources)).toEqual([])
  })
})
