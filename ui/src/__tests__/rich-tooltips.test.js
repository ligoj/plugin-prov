/**
 * Guard: every icon and non-standard control of the plug-in templates has a themed tooltip, never a native `title`.
 * The rule is the host's (helpers/tooltipGuard.js); the content is the host's global LjTip component.
 */
import { describe, expect, it } from 'vitest'
import { tooltipFindings } from '@/__tests__/helpers/tooltipGuard.js'

const sources = import.meta.glob(['../**/*.vue', '!../__tests__/**'], { query: '?raw', import: 'default', eager: true })

describe('rich tooltips', () => {
  it('finds the templates', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(0)
  })

  it('has no gap in the plug-in', () => {
    expect(tooltipFindings(sources)).toEqual([])
  })
})
