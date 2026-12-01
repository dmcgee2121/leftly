import { describe, expect, it } from 'vitest'
import { buildActivityEntries, filterActivity, groupActivityByDay } from '../src/lib/activityFeed'
import type { Account, Bill, Expense } from '../src/types/budget'

const checking: Account = { id: 'chk', name: 'Chase checking', kind: 'checking', balance: 100, balanceUpdatedOn: '2026-12-01' }
const card: Account = { id: 'card', name: 'Visa', kind: 'credit', balance: 50, balanceUpdatedOn: '2026-12-01' }

const expense = (id: string, date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({
  id, name: id, amount, date, category: 'Food', source: 'manual', createdAt: `${date}T12:00:00.000Z`, ...extra,
})
const bill = (id: string, extra: Partial<Bill> = {}): Bill => ({
  id, name: id, amount: 80, dueDate: '2026-12-03', isPaid: false, paidDate: null, category: 'Utilities', ...extra,
})

const expenses = [
  expense('Kroger', '2026-12-02', 54.1, { accountId: 'chk' }),
  expense('Coffee', '2026-12-02', 4.5, { accountId: 'card', notes: 'with Sam', createdAt: '2026-12-02T15:00:00.000Z' }),
  expense('Gas', '2026-12-01', 40),
]
const bills = [bill('Phone', { isPaid: true, paidDate: '2026-12-02', accountId: 'chk' }), bill('Internet')]

describe('activity feed', () => {
  it('includes every expense and only paid bills, dated by paid day', () => {
    const entries = buildActivityEntries(bills, expenses, '2026-12-02')
    expect(entries.map((entry) => entry.item.name).sort()).toEqual(['Coffee', 'Gas', 'Kroger', 'Phone'])
    expect(entries.find((entry) => entry.item.name === 'Phone')?.date).toBe('2026-12-02')
  })

  it('groups by day, newest first, with day totals', () => {
    const days = groupActivityByDay(buildActivityEntries(bills, expenses, '2026-12-02'))
    expect(days.map((day) => [day.date, day.total, day.entries.length])).toEqual([
      ['2026-12-02', 138.6, 3],
      ['2026-12-01', 40, 1],
    ])
    expect(days[0].entries[0].item.name).toBe('Coffee')
  })

  it('filters by account, by no account, and by search across name, notes, category and account', () => {
    const entries = buildActivityEntries(bills, expenses, '2026-12-02')
    const names = (list: typeof entries) => list.map((entry) => entry.item.name).sort()
    expect(names(filterActivity(entries, [checking, card], { account: 'chk' }))).toEqual(['Kroger', 'Phone'])
    expect(names(filterActivity(entries, [checking, card], { account: 'none' }))).toEqual(['Gas'])
    expect(names(filterActivity(entries, [checking, card], { query: 'sam' }))).toEqual(['Coffee'])
    expect(names(filterActivity(entries, [checking, card], { query: 'visa' }))).toEqual(['Coffee'])
    expect(names(filterActivity(entries, [checking, card], { query: 'utilities' }))).toEqual(['Phone'])
  })

  it('treats entries pointing at a deleted account as having no account', () => {
    const entries = buildActivityEntries([], [expense('Old', '2026-12-01', 10, { accountId: 'gone' })], '2026-12-02')
    expect(filterActivity(entries, [checking], { account: 'none' })).toHaveLength(1)
  })
  it('leaves out set-asides and planned spending dated after today', () => {
    const list = [
      expense('Reserve', '2026-12-01', 100, { setAsideForTemplateId: 't1', source: 'recurring' }),
      expense('Trip', '2026-12-10', 300, { isPlanned: true, source: 'recurring' }),
      expense('Dinner', '2026-12-02', 30, { isPlanned: true, source: 'recurring' }),
    ]
    expect(buildActivityEntries([], list, '2026-12-02').map((entry) => entry.item.name)).toEqual(['Dinner'])
  })
})

describe('msUntilNextLocalDay', () => {
  it('waits until just after the next local midnight', async () => {
    const { msUntilNextLocalDay } = await import('../src/hooks/useLocalToday')
    expect(msUntilNextLocalDay(new Date(2026, 11, 1, 23, 59, 0))).toBe(61_000)
    expect(msUntilNextLocalDay(new Date(2026, 11, 1, 0, 0, 0))).toBe(86_401_000)
  })
})
