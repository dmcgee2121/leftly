import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { PLUS_ADDS, PLUS_STAYS_FREE, PRICE_PLACEHOLDER, upgradeStatusLine } from '../src/lib/plusCopy'
import { PlusGate } from '../src/components/PlusGate'
import { PlusBadge } from '../src/components/PlusBadge'

describe('plus copy', () => {
  it('shows the tester line only for testers', () => {
    expect(upgradeStatusLine('tester')).toBe('Plus unlocked for testers')
    expect(upgradeStatusLine('none')).toBeNull()
    expect(upgradeStatusLine('web')).toBeNull()
  })
  it('keeps the free promises and marks bill reminders as later', () => {
    expect(PLUS_STAYS_FREE).toContain('Your data is never locked')
    expect(PLUS_ADDS.find((item) => item.label === 'Bill reminders')?.comingLater).toBe(true)
  })
  it('never hard-codes a price', () => {
    const text = [PRICE_PLACEHOLDER, ...PLUS_STAYS_FREE, ...PLUS_ADDS.map((item) => item.label)].join(' ')
    expect(text).not.toMatch(/\$\s?\d/)
  })
})

describe('PlusGate and PlusBadge', () => {
  it('badge has hidden text for screen readers', () => {
    expect(renderToStaticMarkup(createElement(PlusBadge))).toContain('requires Leftly Plus')
  })
  it('shows children when unlocked (gating is off)', () => {
    const html = renderToStaticMarkup(createElement(PlusGate, { feature: 'x', title: 'T', description: 'D' }, 'secret-child'))
    expect(html).toContain('secret-child')
  })
  it('shows the locked card, read-only content and Back when locked', () => {
    const html = renderToStaticMarkup(
      createElement(PlusGate, { feature: 'x', title: 'Debt payoff', description: 'Plan it.', forceLocked: true, onBack: () => {}, readOnlyContent: createElement('p', null, 'existing-debt') }, 'secret-child'),
    )
    expect(html).not.toContain('secret-child')
    expect(html).toContain('See Leftly Plus')
    expect(html).toContain('Your data is never locked')
    expect(html).toContain('existing-debt')
    expect(html).toContain('>Back<')
  })
})
