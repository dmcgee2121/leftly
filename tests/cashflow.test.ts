import { describe, expect, it } from 'vitest'
import { buildCashFlow, estimateDailySpending, spendableBalance, spendableBalanceAge } from '../src/lib/cashflow'
import type { Account, Bill, BudgetPeriod, Expense, RecurringItemTemplate } from '../src/types/budget'
import type { Subscription } from '../src/lib/subscriptions'

const today = '2026-12-01'
// A two-week pay period that ends Dec 5, so paydays land on Dec 6 and Dec 20.
const period: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-11-22', endDate: '2026-12-05', income: 2000 }
const bill = (over: Partial<Bill>): Bill => ({ id: 'b1', name: 'Rent', amount: 800, dueDate: '2026-12-03', isPaid: false, paidDate: null, category: 'Housing', ...over })
const base = { today, period, bills: [] as Bill[], templates: [] as RecurringItemTemplate[], subscriptions: [] as Subscription[], startingBalance: 1000 as number | null, dailySpending: 0 }

describe('buildCashFlow', () => {
  it('needs a pay period', () => {
    expect(buildCashFlow({ ...base, period: null }).available).toBe(false)
  })
  it('adds paychecks and subtracts bills week by week', () => {
    const cf = buildCashFlow({ ...base, bills: [bill({})] })
    expect(cf.weeks).toHaveLength(4)
    // Week 1 (Dec 1-7): rent out Dec 3, payday Dec 6
    expect(cf.weeks[0].income).toBe(2000)
    expect(cf.weeks[0].bills).toBe(800)
    expect(cf.weeks[0].endBalance).toBe(2200)
    // Dec 20 payday lands in week 3 (Dec 15-21)
    expect(cf.weeks[2].income).toBe(2000)
    expect(cf.endBalance).toBe(4200)
  })
  it('skips paid bills and counts overdue ones in week one', () => {
    const cf = buildCashFlow({ ...base, bills: [bill({ isPaid: true }), bill({ id: 'o', dueDate: '2026-11-25', amount: 50 })] })
    expect(cf.weeks[0].bills).toBe(50)
  })
  it('spreads everyday spending evenly and can go negative', () => {
    const cf = buildCashFlow({ ...base, startingBalance: 100, dailySpending: 40 })
    expect(cf.weeks[0].spending).toBe(280)
    expect(cf.weeks[0].endBalance).toBe(100 + 2000 - 280)
    const poor = buildCashFlow({ ...base, startingBalance: 100, period: { ...period, income: 0 }, dailySpending: 40 })
    expect(poor.goesNegative).toBe(true)
    expect(poor.lowest?.week).toBe(3)
  })
  it('starts from zero and reports change when there is no starting balance', () => {
    const cf = buildCashFlow({ ...base, startingBalance: null, bills: [bill({})] })
    expect(cf.hasStartingBalance).toBe(false)
    expect(cf.goesNegative).toBe(false)
    expect(cf.weeks[0].endBalance).toBe(1200)
  })
  it('includes subscriptions unless a bill with the same name already covers them', () => {
    const sub: Subscription = { id: 's', name: 'Netflix', amount: 15, cycle: 'monthly', renewsOn: '2026-12-10', active: true, createdAt: '' }
    expect(buildCashFlow({ ...base, subscriptions: [sub] }).weeks[1].subscriptions).toBe(15)
    expect(buildCashFlow({ ...base, subscriptions: [sub], bills: [bill({ name: 'Netflix', dueDate: '2026-12-10', amount: 15 })] }).weeks[1].subscriptions).toBe(0)
  })
  it('counts Repeating items items for the next pay periods', () => {
    const template: RecurringItemTemplate = { id: 't', name: 'Phone', amount: 85, category: 'Utilities', kind: 'bill', frequency: 'monthly', dueDay: 12, isActive: true, createdAt: '' } as RecurringItemTemplate
    const cf = buildCashFlow({ ...base, templates: [template] })
    expect(cf.weeks.reduce((sum, week) => sum + week.bills, 0)).toBe(85)
  })
})

describe('mid-week dips and subscription matching', () => {
  it('flags a bill that lands before payday even when the week ends positive', () => {
    const cf = buildCashFlow({ ...base, startingBalance: 100, bills: [bill({ amount: 800 })] })
    expect(cf.weeks[0].endBalance).toBe(1300)
    expect(cf.weeks[0].lowBalance).toBe(-700)
    expect(cf.goesNegative).toBe(true)
    expect(cf.lowest).toEqual({ week: 0, balance: -700 })
  })
  it('only skips the weekly renewal that a bill already covers', () => {
    const sub = { id: 's', name: 'Gym', amount: 15, cycle: 'weekly', renewsOn: '2026-12-02', active: true } as unknown as Subscription
    const cf = buildCashFlow({ ...base, subscriptions: [sub], bills: [bill({ id: 'g', name: 'Gym', amount: 15, dueDate: '2026-12-02' })] })
    const total = cf.weeks.reduce((sum, week) => sum + week.bills + week.subscriptions, 0)
    expect(total).toBe(60)
  })
})

describe('subscription double counting', () => {
  const sub = { id: 's', name: 'Netflix', amount: 15, cycle: 'monthly', renewsOn: '2026-12-10', active: true } as unknown as Subscription
  it('does not deduct a renewal that a paid bill already covers', () => {
    const cf = buildCashFlow({ ...base, subscriptions: [sub], bills: [bill({ id: 'n', name: 'Netflix', amount: 15, dueDate: '2026-12-10', isPaid: true })] })
    expect(cf.weeks.reduce((sum, week) => sum + week.bills + week.subscriptions, 0)).toBe(0)
  })
  it('leaves subscription charges out of the everyday spending average', () => {
    const exp = (name: string, amount: number): Expense => ({ id: name, name, amount, date: '2026-11-03', category: 'Food' }) as Expense
    const snapshot = { id: 's', label: 'p', cadence: 'biweekly', startDate: '2026-11-01', endDate: '2026-11-28', income: 0, bills: [], expenses: [exp('Netflix', 28)], categoryTargets: {}, totals: {}, createdAt: '', archivedAt: '' } as never
    expect(estimateDailySpending({ snapshots: [snapshot], period, expenses: [], today })).toBe(1)
    expect(estimateDailySpending({ snapshots: [snapshot], period, expenses: [], today, subscriptions: [sub] })).toBe(0)
  })
})

describe('helpers', () => {
  it('spendableBalance adds checking and cash only', () => {
    const accounts = [
      { id: 'a', name: 'Checking', kind: 'checking', balance: 500, balanceUpdatedOn: today },
      { id: 'b', name: 'Cash', kind: 'cash', balance: 20, balanceUpdatedOn: today },
      { id: 'c', name: 'Visa', kind: 'credit', balance: 900, balanceUpdatedOn: today },
      { id: 'd', name: 'Savings', kind: 'savings', balance: 3000, balanceUpdatedOn: today },
    ] as Account[]
    expect(spendableBalance(accounts)).toBe(520)
    expect(spendableBalance([accounts[2]])).toBeNull()
  })
  it('spendableBalanceAge reports the oldest checking or cash update', () => {
    const accounts = [
      { id: 'a', name: 'Checking', kind: 'checking', balance: 500, balanceUpdatedOn: '2026-11-25' },
      { id: 'b', name: 'Cash', kind: 'cash', balance: 20, balanceUpdatedOn: '2026-11-30' },
      { id: 'c', name: 'Visa', kind: 'credit', balance: 900, balanceUpdatedOn: '2026-01-01' },
    ] as Account[]
    expect(spendableBalanceAge(accounts, today)).toEqual({ days: 6, oldestOn: '2026-11-25' })
    expect(spendableBalanceAge([accounts[2]], today)).toBeNull()
    expect(spendableBalanceAge([{ ...accounts[0], balanceUpdatedOn: '' }], today)).toEqual({ days: null, oldestOn: null })
  })
  it('estimateDailySpending averages recent finished periods and ignores planned entries', () => {
    const exp = (amount: number, over: Partial<Expense> = {}): Expense => ({ id: String(Math.random()), name: 'x', amount, date: '2026-11-03', category: 'Food', ...over })
    const snapshot = { id: 's', label: 'p', cadence: 'biweekly', startDate: '2026-11-01', endDate: '2026-11-14', income: 0, bills: [], expenses: [exp(140), exp(500, { isPlanned: true }), exp(60, { setAsideForTemplateId: 't' })], categoryTargets: {}, totals: {}, createdAt: '', archivedAt: '' } as never
    expect(estimateDailySpending({ snapshots: [snapshot], period, expenses: [], today })).toBe(10)
  })
})
