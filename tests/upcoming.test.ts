import { describe, expect, it } from 'vitest'
import { buildUpcoming, countDueSoon, describeDaysAway } from '../src/lib/upcoming'
import type { Bill } from '../src/types/budget'
import type { Subscription } from '../src/lib/subscriptions'
import type { SavingsGoal } from '../src/lib/goals'

const today = '2026-12-01'
const bill = (over: Partial<Bill>): Bill => ({ id: 'b', name: 'Rent', amount: 900, dueDate: '2026-12-03', isPaid: false, paidDate: null, category: 'bills' as Bill['category'], ...over })
const sub = (over: Partial<Subscription>): Subscription => ({ id: 's', name: 'Netflix', amount: 15, cycle: 'monthly', renewsOn: '2026-12-05', active: true, createdAt: '', ...over })
const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({ id: 'g', name: 'Trip', target: 1000, saved: 100, targetDate: '2026-12-20', createdAt: '', ...over })

describe('buildUpcoming', () => {
  it('sorts bills, payday, renewals and goals by date', () => {
    const items = buildUpcoming({ bills: [bill({})], payPeriod: { endDate: '2026-12-03' }, subscriptions: [sub({})], goals: [goal({})], windowDays: 30, today })
    expect(items.map((item) => item.kind)).toEqual(['bill', 'payday', 'subscription', 'goal'])
    expect(items[1].date).toBe('2026-12-04')
  })
  it('skips paid bills, inactive subscriptions, reached goals and items past the window', () => {
    const items = buildUpcoming({
      bills: [bill({ isPaid: true }), bill({ id: 'far', dueDate: '2027-02-01' })],
      payPeriod: null,
      subscriptions: [sub({ active: false })],
      goals: [goal({ saved: 1000 }), goal({ id: 'nodate', targetDate: undefined })],
      windowDays: 7,
      today,
    })
    expect(items).toEqual([])
  })
  it('keeps overdue unpaid bills and flags them', () => {
    const [item] = buildUpcoming({ bills: [bill({ dueDate: '2026-11-28' })], payPeriod: null, subscriptions: [], goals: [], windowDays: 7, today })
    expect(item.overdue).toBe(true)
    expect(item.daysAway).toBe(-3)
  })
  it('finds the next renewal for an old renewal date', () => {
    const [item] = buildUpcoming({ bills: [], payPeriod: null, subscriptions: [sub({ renewsOn: '2026-09-04' })], goals: [], windowDays: 7, today })
    expect(item.date).toBe('2026-12-04')
  })
  it('counts unpaid bills due within 3 days, including overdue', () => {
    const items = buildUpcoming({ bills: [bill({ dueDate: '2026-11-30' }), bill({ id: 'x', dueDate: '2026-12-10' }), bill({ id: 'y', dueDate: '2026-12-04' })], payPeriod: null, subscriptions: [], goals: [], windowDays: 30, today })
    expect(countDueSoon(items)).toBe(2)
  })
  it('describes days away in plain words', () => {
    expect(describeDaysAway(0)).toBe('Today')
    expect(describeDaysAway(1)).toBe('Tomorrow')
    expect(describeDaysAway(5)).toBe('In 5 days')
    expect(describeDaysAway(-2)).toBe('2 days overdue')
  })
})

describe('next paycheck bills in Coming up', () => {
  const nextPaycheckBills = [
    { templateId: 'util', name: 'Utilities', amount: 145, dueDate: '2026-12-12' },
    { templateId: 'rent', name: 'Rent', amount: 1200, dueDate: '2027-01-01' },
  ]

  it('lists Repeating items bills for the next paycheck that fall in the window, marked as next paycheck', () => {
    const items = buildUpcoming({ bills: [], payPeriod: null, subscriptions: [], goals: [], windowDays: 20, today: '2026-12-02', nextPaycheckBills })
    expect(items.map((item) => [item.kind, item.title, item.daysAway, item.note])).toEqual([['next-bill', 'Utilities', 10, 'Next paycheck']])
  })

  it('leaves them out when they are further than the window', () => {
    const items = buildUpcoming({ bills: [], payPeriod: null, subscriptions: [], goals: [], windowDays: 7, today: '2026-12-02', nextPaycheckBills })
    expect(items).toEqual([])
  })

  it('does not count them as bills due soon', () => {
    const items = buildUpcoming({ bills: [], payPeriod: null, subscriptions: [], goals: [], windowDays: 30, today: '2026-12-10', nextPaycheckBills })
    expect(countDueSoon(items)).toBe(0)
  })
})
