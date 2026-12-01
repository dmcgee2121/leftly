import { beforeEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { IntroSplash } from '../src/components/IntroSplash'
import {
  INTRO_TAGLINE,
  INTRO_TIMING,
  INTRO_WORDMARK,
  getIntroSchedule,
  hasIntroPlayed,
  letterDelayMs,
  markIntroPlayed,
  resetIntroForTests,
} from '../src/lib/intro'

describe('intro screen', () => {
  beforeEach(() => resetIntroForTests())

  it('renders the wordmark, tagline and leaf, hidden from screen readers', () => {
    const html = renderToStaticMarkup(<IntroSplash />)
    expect(html).toContain('aria-hidden="true"')
    for (const letter of INTRO_WORDMARK) expect(html).toContain(`>${letter}</span>`)
    expect(html).toContain(INTRO_TAGLINE.replace("'", '&#x27;'))
    expect(html).toContain('leftly-intro-leaf')
  })

  it('renders nothing once it has played this launch', () => {
    markIntroPlayed()
    expect(hasIntroPlayed()).toBe(true)
    expect(renderToStaticMarkup(<IntroSplash />)).toBe('')
  })

  it('staggers letters and finishes inside a few seconds', () => {
    expect(letterDelayMs(0)).toBe(INTRO_TIMING.letterStartMs)
    expect(letterDelayMs(3) - letterDelayMs(2)).toBe(INTRO_TIMING.letterStepMs)
    const normal = getIntroSchedule(false)
    expect(normal.leaveAtMs).toBeLessThan(normal.doneAtMs)
    expect(normal.doneAtMs).toBeLessThanOrEqual(3000)
  })

  it('uses a shorter schedule for reduced motion', () => {
    const reduced = getIntroSchedule(true)
    expect(reduced.doneAtMs).toBeLessThan(getIntroSchedule(false).doneAtMs)
    expect(reduced.leaveAtMs).toBeLessThan(reduced.doneAtMs)
  })
})
