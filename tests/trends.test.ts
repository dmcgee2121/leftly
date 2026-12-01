import { describe, expect, it } from 'vitest'
import { buildTrends } from '../src/lib/trends'
import type { Bill, Expense, PayPeriodSnapshot } from '../src/types/budget'

const bill = (over: Partial<Bill> = {}): Bill => ({ id: 'b', name: 'Rent', amount: 500, dueDate: '2026-11-05', isPaid: true, paidDate: '2026-11-04', category: 'Housing', ...over })
const exp = (over: Partial<Expense>): Expense => ({ id: Math.random().toString(), name: 'Groceries', amount: 50, date: '2026-11-02', category: 'Food', ...over })
const snap = (n: number, over: Partial<PayPeriodSnapshot> = {}): PayPeriodSnapshot =>
  ({
    id: `p${n}`, label: `Period ${n}`, cadence: 'biweekly', startDate: `2026-0${n}-01`, endDate: `2026-0${n}-14`, income: 2000,
    bills: [bill()], expenses: [], categoryTargets: {}, totals: { totalBills: 500, paidBills: 500, unpaidBills: 0, totalExpenses: 0, totalSetAsides: 0, safeToSpend: 0, leftover: 100 },
    createdAt: '', archivedAt: '', ...over,
  }) as PayPeriodSnapshot

describe('buildTrends', () => {
  it('is calm with no history', () => {
    const t = buildTrends([])
    expect(t.periodCount).toBe(0)
    expect(t.leftoverStreak).toBe(0)
    expect(t.busiestWeekday).toBeNull()
  })
  it('counts the leftover streak from the most recent period back', () => {
    const t = buildTrends([snap(1, { totals: { ...snap(1).totals, leftover: -20 } }), snap(2), snap(3)])
    expect(t.leftoverStreak).toBe(2)
  })
  it('counts on-time bill streaks and breaks on a late or unpaid bill', () => {
    const t = buildTrends([snap(1), snap(2, { bills: [bill({ paidDate: '2026-11-09' })] }), snap(3), snap(4)])
    expect(t.onTimeStreak).toBe(2)
  })
  it('flags a category that jumped against the earlier average', () => {
    const t = buildTrends([
      snap(1, { expenses: [exp({ amount: 100 })] }),
      snap(2, { expenses: [exp({ amount: 100 })] }),
      snap(3, { expenses: [exp({ amount: 220 })] }),
    ])
    expect(t.categoryMoves[0]).toMatchObject({ category: 'Food', direction: 'up', change: 120 })
  })
  it('ignores small category changes', () => {
    const t = buildTrends([snap(1, { expenses: [exp({ amount: 100 })] }), snap(2, { expenses: [exp({ amount: 110 })] })])
    expect(t.categoryMoves).toEqual([])
  })
  it('finds the busiest weekday and repeat spots, skipping set-asides', () => {
    // 2026-11-02 is a Monday, 2026-11-03 a Tuesday
    const t = buildTrends(
      [snap(1, { expenses: [exp({ date: '2026-11-02', amount: 30 }), exp({ date: '2026-11-02', amount: 30 }), exp({ date: '2026-11-03', amount: 10 }), exp({ amount: 999, setAsideForTemplateId: 'x' })] })],
      [exp({ date: '2026-11-09', amount: 20 })],
    )
    expect(t.busiestWeekday?.label).toBe('Monday')
    expect(t.repeatSpots[0]).toMatchObject({ name: 'Groceries', count: 4 })
    expect(t.habitPeriods).toBe(2)
  })
})

describe('streaks beyond the chart window', () => {
  it('counts every qualifying period, not just the latest six', () => {
    const t = buildTrends([1, 2, 3, 4, 5, 6, 7, 8].map((n) => snap(n)))
    expect(t.leftover).toHaveLength(6)
    expect(t.leftoverStreak).toBe(8)
    expect(t.onTimeStreak).toBe(8)
  })
})

describe('planned expenses', () => {
  it('are left out of weekday and repeat-spot habits', () => {
    const planned = [1, 2, 3].map(() => exp({ name: 'Groceries', amount: 80, date: '2026-11-03', isPlanned: true }))
    const t = buildTrends([snap(1)], planned)
    expect(t.busiestWeekday).toBeNull()
    expect(t.repeatSpots).toEqual([])
    expect(t.habitPeriods).toBe(1)
  })
})
