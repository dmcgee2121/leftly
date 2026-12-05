import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { generateRecurringItems, syncTemplateIntoPeriod } from '../src/lib/recurring'
import type { BudgetPeriod } from '../src/types/budget'
import { bill, template } from './fixtures'

// Donavan's case: pay period Dec 4–18, utilities added to Repeating items due Dec 12.
const period: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-04', endDate: '2026-12-18', income: 2000 }
const utilities = template({ id: 'util', name: 'Utilities', amount: 145, category: 'Utilities', frequency: 'monthly', scheduleType: 'monthly', dueDay: 12 })

describe('a Repeating items item counts in the running pay period right away', () => {
  it('adding an item due this pay period adds its bill and lowers Money left over', () => {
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
    // And "Apply Repeating items" afterwards still adds nothing new.
    expect(generateRecurringItems({ templates: [utilities], period, existingBills: again.bills }).bills).toHaveLength(1)
  })

  it('a one-time item is used up once it lands in the pay period', () => {
    const oneTime = { ...utilities, frequency: 'one-time' as const, scheduleType: undefined, dueDay: undefined, anchorDate: '2026-12-12' }
    const synced = syncTemplateIntoPeriod({ template: oneTime, period, bills: [], expenses: [] })
    expect(synced.bills).toHaveLength(1)
    expect(synced.template.isActive).toBe(false)
  })
})

describe('editing an item whose bill is already in the pay period (Codex review)', () => {
  it('moving the due day of a paid monthly bill does not add it again', () => {
    const first = syncTemplateIntoPeriod({ template: utilities, period, bills: [], expenses: [] })
    const paid = first.bills.map((item) => ({ ...item, isPaid: true }))
    const moved = syncTemplateIntoPeriod({ template: { ...utilities, dueDay: 14 }, period, bills: paid, expenses: [], replaceUnpaid: true })
    expect(moved.bills.map((item) => [item.dueDate, item.isPaid])).toEqual([['2026-12-12', true]])
    expect(calculatePayPeriodTotals(period, moved.bills, moved.expenses).safeToSpend).toBe(1855)
  })

  it('a biweekly item with one of two bills paid keeps the other when edited', () => {
    const water = template({ id: 'w', name: 'Water', amount: 30, frequency: 'biweekly', scheduleType: 'biweekly', dayOfWeek: 5, anchorDate: '2026-12-04' })
    const longPeriod: BudgetPeriod = { ...period, endDate: '2026-12-31' }
    const first = syncTemplateIntoPeriod({ template: water, period: longPeriod, bills: [], expenses: [] })
    expect(first.bills).toHaveLength(2)
    const onePaid = first.bills.map((item, index) => (index === 0 ? { ...item, isPaid: true } : item))
    const edited = syncTemplateIntoPeriod({ template: { ...water, amount: 35 }, period: longPeriod, bills: onePaid, expenses: [], replaceUnpaid: true })
    expect(edited.bills.map((item) => [item.dueDate, item.amount, item.isPaid])).toEqual([
      ['2026-12-04', 30, true],
      ['2026-12-18', 35, false],
    ])
  })

  it('editing a one-time item that already landed keeps its bill (with the new amount)', () => {
    const oneTime = { ...utilities, frequency: 'one-time' as const, scheduleType: undefined, dueDay: undefined, anchorDate: '2026-12-12' }
    const landed = syncTemplateIntoPeriod({ template: oneTime, period, bills: [], expenses: [] })
    expect(landed.template.isActive).toBe(false)
    const edited = syncTemplateIntoPeriod({ template: { ...landed.template, amount: 160 }, period, bills: landed.bills, expenses: landed.expenses, replaceUnpaid: true })
    expect(edited.bills.map((item) => [item.dueDate, item.amount])).toEqual([['2026-12-12', 160]])
    expect(edited.template.isActive).toBe(false)
  })

  it('a paid one-time item is not added again when edited', () => {
    const oneTime = { ...utilities, frequency: 'one-time' as const, scheduleType: undefined, dueDay: undefined, anchorDate: '2026-12-12' }
    const landed = syncTemplateIntoPeriod({ template: oneTime, period, bills: [], expenses: [] })
    const paid = landed.bills.map((item) => ({ ...item, isPaid: true }))
    const edited = syncTemplateIntoPeriod({ template: { ...landed.template, amount: 160, anchorDate: '2026-12-13' }, period, bills: paid, expenses: [], replaceUnpaid: true })
    expect(edited.bills.map((item) => [item.dueDate, item.amount, item.isPaid])).toEqual([['2026-12-12', 145, true]])
  })
})

describe('release review (#123)', () => {
  it('a paid one-time item with a set-aside stays used up after an edit, so it stops setting money aside', () => {
    const oneTime = { ...utilities, frequency: 'one-time' as const, scheduleType: undefined, dueDay: undefined, anchorDate: '2026-12-12', setAsideEnabled: true, setAsideAmount: 50 }
    const landed = syncTemplateIntoPeriod({ template: oneTime, period, bills: [], expenses: [] })
    const paid = landed.bills.map((item) => ({ ...item, isPaid: true }))
    const edited = syncTemplateIntoPeriod({ template: { ...landed.template, name: 'Utilities (Dec)' }, period, bills: paid, expenses: landed.expenses, replaceUnpaid: true })
    expect(edited.template.isActive).toBe(false)
    const nextPeriod: BudgetPeriod = { ...period, startDate: '2026-12-19', endDate: '2027-01-01' }
    expect(generateRecurringItems({ templates: [edited.template], period: nextPeriod }).expenses).toEqual([])
  })
})
