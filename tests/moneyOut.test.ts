import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { buildMoneyOutLines, filterMoneyOut, groupMoneyOut, sumCounts } from '../src/lib/moneyOut'
import { allocateSetAsideCoverage } from '../src/lib/setAside'
import { subscriptionChargesInPeriod, type Subscription } from '../src/lib/subscriptions'
import type { Bill, Expense } from '../src/types/budget'

const period = { cadence: 'biweekly' as const, startDate: '2026-12-04', endDate: '2026-12-17', income: 2200.34 }
const bill = (id: string, amount: number, dueDate: string, extra: Partial<Bill> = {}): Bill => ({ id, name: id, amount, dueDate, isPaid: false, category: 'Housing', ...extra })
const spend = (id: string, amount: number, date: string, extra: Partial<Expense> = {}): Expense => ({ id, name: id, amount, date, category: 'Food', ...extra })
const sub = (id: string, amount: number, renewsOn: string): Subscription => ({ id, name: id, amount, cycle: 'monthly', renewsOn, active: true, createdAt: '2026-12-01T00:00:00Z' })

const bills = [
  bill('Rent', 1200, '2026-12-10', { templateId: 'rent' }),
  bill('Utilities', 89.4, '2026-12-12', { isPaid: true, paidDate: '2026-12-11' }),
  bill('Phone', 111.82, '2026-12-05', { accountId: 'card' }),
]
const expenses = [
  spend('Groceries', 76.46, '2026-12-06', { notes: 'weekly shop' }),
  spend('Gas', 50.01, '2026-12-04', { category: 'Transportation' }),
  spend('Rent set-aside', 600, '2026-12-04', { setAsideForTemplateId: 'rent', isPlanned: true }),
]
const subscriptions = [sub('Gym', 25.4, '2026-12-17'), sub('VPN', 12.83, '2026-12-05')]
const reserves = { rent: 300 }

function setup() {
  const charges = subscriptionChargesInPeriod(subscriptions, period, [...bills, ...expenses])
  const coverage = allocateSetAsideCoverage(bills, expenses, reserves)
  const lines = buildMoneyOutLines(bills, expenses, charges, coverage)
  const totals = calculatePayPeriodTotals(period, bills, expenses, reserves, charges.reduce((sum, charge) => sum + charge.amount, 0))
  return { lines, totals }
}

describe('Money Out list', () => {
  it('adds up to the same money out as the Overview, saved-up rent included', () => {
    const { lines, totals } = setup()
    expect(Math.round((period.income - sumCounts(lines)) * 100) / 100).toBe(totals.safeToSpend)
    const rent = lines.find((line) => line.name === 'Rent')
    // $600 set aside this paycheck plus $300 saved before pay $900 of the $1,200 rent.
    expect(rent && rent.kind === 'bill' ? [rent.covered, rent.counts] : null).toEqual([900, 300])
  })

  it('lists everything in date order, with subscriptions renewing in the pay period', () => {
    const { lines } = setup()
    expect(lines.map((line) => line.name)).toEqual(['Gas', 'Rent set-aside', 'Phone', 'VPN', 'Groceries', 'Rent', 'Utilities', 'Gym'])
  })

  it('filters to bills, spending or subscriptions; saving up for a bill sits with bills', () => {
    const { lines } = setup()
    const names = (filter: 'bills' | 'spending' | 'subscriptions') => filterMoneyOut(lines, [], { filter }).map((line) => line.name)
    expect(names('bills')).toEqual(['Rent set-aside', 'Phone', 'Rent', 'Utilities'])
    expect(names('spending')).toEqual(['Gas', 'Groceries'])
    expect(names('subscriptions')).toEqual(['VPN', 'Gym'])
  })

  it('search finds a name, category, note or account', () => {
    const { lines } = setup()
    const find = (query: string) => filterMoneyOut(lines, [{ id: 'card', name: 'Visa card' }], { query }).map((line) => line.name)
    expect(find('weekly')).toEqual(['Groceries'])
    expect(find('transport')).toEqual(['Gas'])
    expect(find('visa')).toEqual(['Phone'])
    expect(find('gym')).toEqual(['Gym'])
  })

  it('groups like the sheet, and group totals add up to the whole list', () => {
    const { lines } = setup()
    const groups = groupMoneyOut(lines)
    expect(groups.map((group) => group.label)).toEqual(['Bills', 'Spending', 'Subscriptions'])
    expect(Math.round(groups.reduce((sum, group) => sum + group.total, 0) * 100) / 100).toBe(sumCounts(lines))
    expect(groupMoneyOut(filterMoneyOut(lines, [], { filter: 'spending' })).map((group) => group.label)).toEqual(['Spending'])
  })
})
