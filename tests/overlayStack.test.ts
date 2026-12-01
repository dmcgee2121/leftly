import { describe, expect, it, vi } from 'vitest'
import { closeTopOverlay, openOverlayCount, registerOpenOverlay } from '../src/lib/overlayStack'

describe('overlayStack', () => {
  it('closes the newest panel first and reports when none are open', () => {
    const first = vi.fn()
    const second = vi.fn()
    const unregisterFirst = registerOpenOverlay(first)
    const unregisterSecond = registerOpenOverlay(second)
    expect(closeTopOverlay()).toBe(true)
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()
    unregisterSecond()
    expect(closeTopOverlay()).toBe(true)
    expect(first).toHaveBeenCalledTimes(1)
    unregisterFirst()
    expect(openOverlayCount()).toBe(0)
    expect(closeTopOverlay()).toBe(false)
  })
})
