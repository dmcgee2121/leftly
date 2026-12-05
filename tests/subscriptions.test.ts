import { describe, expect, it } from 'vitest'
import {
  addCycles, daysUntil, detectSubscriptionCandidates, monthlyCost, nextRenewal, normalizeSubscriptions,
  parseSubscriptionAmount, summarizeSubscriptions, type Subscription,
} from '../src/lib/subscriptions'
import type { Expense } from '../src/types/budget'

const sub = (over: Partial<Subscription>): Subscription => ({
  id: 'x', name: 'Netflix', amount: 15.99, cycle: 'monthly', renewsOn: '2026-11-20', active: true, createdAt: '2026-01-01T00:00:00.000Z', ...over,
})

describe('dates', () => {
  it('adds cycles and keeps the day of month where possible', () => {
    expect(addCycles('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
    expect(addCycles('2026-01-31', 'monthly', 2)).toBe('2026-03-31')
    expect(addCycles('2026-03-05', 'weekly', 2)).toBe('2026-03-19')
    expect(addCycles('2024-02-29', 'yearly', 1)).toBe('2025-02-28')
    expect(addCycles('nope', 'monthly', 1)).toBeNull()
  })
  it('finds the next renewal on or after today', () => {
    expect(nextRenewal({ renewsOn: '2026-12-10', cycle: 'monthly' }, '2026-12-01')).toBe('2026-12-10')
    expect(nextRenewal({ renewsOn: '2026-11-20', cycle: 'monthly' }, '2026-12-01')).toBe('2026-12-20')
    expect(nextRenewal({ renewsOn: '2026-12-01', cycle: 'monthly' }, '2026-12-01')).toBe('2026-12-01')
    expect(nextRenewal({ renewsOn: '2026-11-01', cycle: 'weekly' }, '2026-12-01')).toBe('2026-12-06')
    expect(nextRenewal({ renewsOn: 'bad', cycle: 'weekly' }, '2026-12-01')).toBeNull()
  })
  it('counts days until', () => {
    expect(daysUntil('2026-12-05', '2026-12-01')).toBe(4)
    expect(daysUntil('2026-11-30', '2026-12-01')).toBe(-1)
  })
})

describe('costs', () => {
  it('converts every cycle to a monthly cost', () => {
    expect(monthlyCost({ amount: 12, cycle: 'monthly' })).toBe(12)
    expect(monthlyCost({ amount: 120, cycle: 'yearly' })).toBe(10)
    expect(monthlyCost({ amount: 3, cycle: 'weekly' })).toBeCloseTo(13, 5)
  })
  it('summarizes active subscriptions and renewals this week', () => {
    const list = [sub({ id: 'a', amount: 10, renewsOn: '2026-12-03' }), sub({ id: 'b', amount: 120, cycle: 'yearly', renewsOn: '2027-06-01' }), sub({ id: 'c', amount: 50, active: false })]
    const summary = summarizeSubscriptions(list, '2026-12-01')
    expect(summary).toMatchObject({ activeCount: 2, pausedCount: 1, monthly: 20, yearly: 240 })
    expect(summary.renewingSoon.map((entry) => entry.item.id)).toEqual(['a'])
  })
})

describe('input and storage', () => {
  it('parses amounts', () => {
    expect(parseSubscriptionAmount('$15.99')).toBe(15.99)
    expect(parseSubscriptionAmount('0')).toBeNull()
    expect(parseSubscriptionAmount('abc')).toBeNull()
  })
  it('drops unreadable saved items and fills defaults', () => {
    const result = normalizeSubscriptions([{ name: ' Spotify ', amount: '9.99', renewsOn: '2026-12-02' }, { name: '', amount: 5, renewsOn: '2026-12-02' }, { name: 'X', amount: 5, renewsOn: 'bad' }, null])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ name: 'Spotify', amount: 9.99, cycle: 'monthly', active: true })
    expect(normalizeSubscriptions('nope')).toEqual([])
  })
})

describe('detectSubscriptionCandidates', () => {
  const e = (name: string, date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({ id: name + date, name, amount, date, category: 'Other / Misc', ...extra })
  it('finds a monthly charge with changing reference numbers', () => {
    const found = detectSubscriptionCandidates([e('SPOTIFY 8812', '2026-10-05', 9.99), e('SPOTIFY 9921', '2026-11-05', 9.99)], [], '2026-12-01')
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ cycle: 'monthly', amount: 9.99, renewsOn: '2026-12-05' })
  })
  it('ignores one-offs, irregular gaps, different amounts, Repeating items items and already tracked names', () => {
    expect(detectSubscriptionCandidates([e('Shop', '2026-11-05', 5)], [], '2026-12-01')).toEqual([])
    expect(detectSubscriptionCandidates([e('Shop', '2026-10-05', 5), e('Shop', '2026-10-17', 5)], [], '2026-12-01')).toEqual([])
    expect(detectSubscriptionCandidates([e('Shop', '2026-10-05', 5), e('Shop', '2026-11-05', 6)], [], '2026-12-01')).toEqual([])
    expect(detectSubscriptionCandidates([e('Rent', '2026-10-05', 5, { source: 'recurring' }), e('Rent', '2026-11-05', 5, { source: 'recurring' })], [], '2026-12-01')).toEqual([])
    expect(detectSubscriptionCandidates([e('Spotify', '2026-10-05', 9.99), e('Spotify', '2026-11-05', 9.99)], [sub({ name: 'Spotify Premium' })], '2026-12-01')).toEqual([])
  })
})
