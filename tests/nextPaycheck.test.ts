import { describe, expect, it } from 'vitest'
import { buildRecurringPreview, generateRecurringItems, previewItemKey } from '../src/lib/recurring'
import { sortUnpaidForNextPeriod, suggestNextPeriodDates } from '../src/lib/nextPaycheck'
import type { BudgetPeriod } from '../src/types/budget'
import { bill, template } from './fixtures'

// The example from Proposal 03: a Dec 4–17 paycheck, then Dec 18–31.
const first: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-04', endDate: '2026-12-17', income: 2200.34 }
const next: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-18', endDate: '2026-12-31', income: 2200.34 }
const templates = [
  template({ id: 'utilities', name: 'Utilities', dueDay: 12 }),
  template({ id: 'due16', name: 'Bill due the 16th', dueDay: 16 }),
  template({ id: 'car', name: 'Car Note', amount: 309.5, dueDay: 21 }),
  template({ id: 'rent', name: 'Rent share', amount: 525, frequency: 'every-pay-period' }),
  template({ id: 'game', name: 'Game', amount: 26.45, frequency: 'one-time', anchorDate: '2026-12-04' }),
]
const names = (period: BudgetPeriod, list = templates) => generateRecurringItems({ templates: list, period }).bills.map((item) => item.name).sort()

describe('starting the next paycheck', () => {
  it('suggests the dates right after this paycheck, for each cadence', () => {
    expect(suggestNextPeriodDates(first)).toEqual({ startDate: '2026-12-18', endDate: '2026-12-31' })
    expect(suggestNextPeriodDates({ cadence: 'weekly', endDate: '2026-12-31' })).toEqual({ startDate: '2027-01-01', endDate: '2027-01-07' })
    expect(suggestNextPeriodDates({ cadence: 'monthly', endDate: '2026-12-31' })).toEqual({ startDate: '2027-01-01', endDate: '2027-01-31' })
    expect(suggestNextPeriodDates({ cadence: 'monthly', endDate: '2027-01-30' })).toEqual({ startDate: '2027-01-31', endDate: '2027-02-27' })
  })

  it('lands each repeating item only when its date falls inside the paycheck; one-time items never repeat', () => {
    expect(names(first)).toEqual(['Bill due the 16th', 'Game', 'Rent share', 'Utilities'])
    // After the first paycheck the one-time item is used up.
    const afterFirst = generateRecurringItems({ templates, period: first }).templates
    expect(names(next, afterFirst)).toEqual(['Car Note', 'Rent share'])
    // Even if it were still switched on, its date is not in Dec 18–31.
    expect(names(next)).toEqual(['Car Note', 'Rent share'])
  })

  it('leaves out what the person unticked, set-asides included', () => {
    const withSaving = [...templates, template({ id: 'insurance', name: 'Insurance', amount: 600, dueDay: 2, setAsideEnabled: true, setAsideAmount: 100 })]
    const preview = buildRecurringPreview({ templates: withSaving, period: next })
    const car = preview.bills.find((item) => item.templateId === 'car')!
    const saving = preview.setAsides.find((item) => item.templateId === 'insurance')!
    const generated = generateRecurringItems({ templates: withSaving, period: next, skip: new Set([previewItemKey(car), previewItemKey(saving)]) })
    expect(generated.bills.map((item) => item.name)).toEqual(['Rent share'])
    expect(generated.expenses).toEqual([])
    // Unticking does not change the item itself, so it comes back next time.
    expect(generated.templates.find((item) => item.id === 'car')?.isActive).toBe(true)
  })

  it('only offers unpaid bills to carry over; a one-time bill dated in the next paycheck moves with it', () => {
    const unpaid = [
      bill({ id: 'late', name: 'Phone', dueDate: '2026-12-15' }),
      bill({ id: 'early', name: 'Dentist', dueDate: '2026-12-22' }),
      bill({ id: 'plan', name: 'Car Note', dueDate: '2026-12-21', source: 'recurring', templateId: 'car' }),
    ]
    const sorted = sortUnpaidForNextPeriod(unpaid, next)
    expect(sorted.movesByDate.map((item) => item.name)).toEqual(['Dentist'])
    expect(sorted.offerToCarry.map((item) => item.name)).toEqual(['Phone'])
  })
})
