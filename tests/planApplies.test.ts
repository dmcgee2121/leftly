import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { generateRecurringItems, syncTemplateIntoPeriod } from '../src/lib/recurring'
import type { BudgetPeriod } from '../src/types/budget'
import { bill, template } from './fixtures'

// Donavan's case: pay period Dec 4–18, utilities added to Bill Plan due Dec 12.
const period: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-04', endDate: '2026-12-18', income: 2000 }
const utilities = template({ id: 'util', name: 'Utilities', amount: 145, category: 'Utilities', frequency: 'monthly', scheduleType: 'monthly', dueDay: 12 })

describe('a Bill Plan item counts in the running pay period right away', () => {
  it('adding an item due this pay period adds its bill and lowers Safe to spend', () => {
    const manual = bill({ id: 'm', amount: 100, dueDate: '2026-12-06' })
    const synced = syncTemplateIntoPeriod({ template: utilities, period, bills: [manual], expenses: [] })
    expect(synced.bills.map((item) => [item.name, item.dueDate, item.amount])).toContainEqual(['Utilities', '2026-12-12', 145])
    expect(synced.addedBills).toHaveLength(1)
    expect(calculatePayPeriodTotals(period, synced.bills, synced.expenses).safeToSpend).toBe(1755)
  })

  it('an item not due this pay period changes nothing yet', () => {
    const later = { ...utilities, dueDay: 25 }
    const synced = syncTemplateIntoPeriod({ template: later, period, bills: [], expenses: [] })
    expect(synced.bills).toEqual([])
    expect(synced.changed).toBe(false)
  })

  it('editing an item updates its unpaid bill instead of adding a second one', () => {
    const first = syncTemplateIntoPeriod({ template: utilities, period, bills: [], expenses: [] })
    const edited = syncTemplateIntoPeriod({ template: { ...utilities, amount: 160, dueDay: 14 }, period, bills: first.bills, expenses: first.expenses, replaceUnpaid: true })
    expect(edited.bills.map((item) => [item.dueDate, item.amount])).toEqual([['2026-12-14', 160]])
  })

  it('editing leaves a bill that is already paid alone', () => {
    const first = syncTemplateIntoPeriod({ template: utilities, period, bills: [], expenses: [] })
    const paid = first.bills.map((item) => ({ ...item, isPaid: true }))
    const edited = syncTemplateIntoPeriod({ template: { ...utilities, amount: 160 }, period, bills: paid, expenses: [], replaceUnpaid: true })
    expect(edited.bills.map((item) => [item.amount, item.isPaid])).toEqual([[145, true]])
  })

  it('adding an item twice never doubles its bill', () => {
    const first = syncTemplateIntoPeriod({ template: utilities, period, bills: [], expenses: [] })
    const again = syncTemplateIntoPeriod({ template: utilities, period, bills: first.bills, expenses: first.expenses })
    expect(again.bills).toHaveLength(1)
    // And "Apply Bill Plan" afterwards still adds nothing new.
    expect(generateRecurringItems({ templates: [utilities], period, existingBills: again.bills }).bills).toHaveLength(1)
  })

  it('a one-time item is used up once it lands in the pay period', () => {
    const oneTime = { ...utilities, frequency: 'one-time' as const, scheduleType: undefined, dueDay: undefined, anchorDate: '2026-12-12' }
    const synced = syncTemplateIntoPeriod({ template: oneTime, period, bills: [], expenses: [] })
    expect(synced.bills).toHaveLength(1)
    expect(synced.template.isActive).toBe(false)
  })
})
