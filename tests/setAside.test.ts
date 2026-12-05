import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { generateRecurringItems } from '../src/lib/recurring'
import { allocateSetAsideCoverage, closeSetAsideReserves, readSetAsideReserves, suggestedSetAside } from '../src/lib/setAside'
import { buildPlanningHorizon } from '../src/lib/planningHorizon'
import { buildForecast } from '../src/lib/forecast'
import type { BudgetPeriod, RecurringItemTemplate } from '../src/types/budget'
import { bill, expense, period, template } from './fixtures'

const rent = template({ id: 'rent', name: 'Rent', amount: 1200, category: 'Housing', frequency: 'monthly', scheduleType: 'monthly', dueDay: 1, setAsideEnabled: true, setAsideAmount: 600 })

const periods: Array<[string, string]> = [
  ['2026-12-01', '2026-12-14'],
  ['2026-12-15', '2026-12-28'],
  ['2026-12-29', '2027-01-11'],
  ['2027-01-12', '2027-01-25'],
]

/** Runs pay periods back to back the way the app does: generate items, count totals, close the reserve. */
function runPeriods(templates: RecurringItemTemplate[], income = 2000) {
  let current = templates
  return periods.map(([startDate, endDate]) => {
    const payPeriod: BudgetPeriod = { cadence: 'biweekly', startDate, endDate, income }
    const generated = generateRecurringItems({ templates: current, period: payPeriod })
    const totals = calculatePayPeriodTotals(payPeriod, generated.bills, generated.expenses, readSetAsideReserves(generated.templates))
    current = closeSetAsideReserves(generated.templates, generated.bills, generated.expenses)
    return { totals, saved: current.find((item) => item.id === 'rent')?.setAsideSaved ?? 0 }
  })
}

describe('set-aside money pays the bill when it comes due', () => {
  it('charges $600 a paycheck for a $1,200 rent with $600 set aside, never $1,800', () => {
    const results = runPeriods([rent])
    // The very first rent comes before anything was saved, so that paycheck pays all $1,200 of it.
    // After that every paycheck pays $600.
    expect(results.map((result) => 2000 - result.totals.safeToSpend)).toEqual([1200, 600, 600, 600])
    // Two rent payments ($2,400) plus $600 already saved toward the next one. Before this fix it was $4,800.
    expect(results.reduce((sum, result) => sum + 2000 - result.totals.safeToSpend, 0)).toBe(3000)
    // The reserve fills up between due dates and is used up on rent week.
    expect(results.map((result) => result.saved)).toEqual([0, 600, 0, 600])
  })

  it('charges the rest of the bill when not enough was set aside', () => {
    const small = { ...rent, setAsideAmount: 300 }
    const results = runPeriods([small])
    // First period: 300 set aside covers 300 of rent, so 300 + 900 = 1,200. Then 300 saved, then 300 + 300 covers 600 of the next rent.
    expect(results.map((result) => 2000 - result.totals.safeToSpend)).toEqual([1200, 300, 900, 300])
  })

  it('leaves bills without a set-aside alone', () => {
    const internet = template({ id: 'net', amount: 80, dueDay: 5 })
    const totals = calculatePayPeriodTotals({ income: 1000 }, [bill({ amount: 80, templateId: 'net' })], [])
    expect(totals.safeToSpend).toBe(920)
    expect(totals.coveredBySetAside).toBe(0)
    expect(readSetAsideReserves([internet])).toEqual({})
  })

  it('never covers more than the bill and spends the reserve on the earliest bill first', () => {
    const coverage = allocateSetAsideCoverage(
      [bill({ id: 'late', amount: 100, dueDate: '2024-01-25', templateId: 'rent' }), bill({ id: 'early', amount: 100, dueDate: '2024-01-16', templateId: 'rent' })],
      [expense({ id: 's', amount: 50, setAsideForTemplateId: 'rent' })],
      { rent: 120 },
    )
    expect(coverage.get('early')).toBe(100)
    expect(coverage.get('late')).toBe(70)
  })

  it('keeps the money for a bill that is carried over unpaid', () => {
    const bills = [bill({ id: 'r', amount: 1200, templateId: 'rent' })]
    const expenses = [expense({ id: 's', amount: 600, setAsideForTemplateId: 'rent' })]
    const withSaved = { ...rent, setAsideSaved: 600 }
    expect(closeSetAsideReserves([withSaved], bills, expenses)[0].setAsideSaved).toBeUndefined()
    expect(closeSetAsideReserves([withSaved], bills, expenses, new Set(['r']))[0].setAsideSaved).toBe(1200)
  })

  it('suggests what to set aside so the bill is covered on time', () => {
    expect(suggestedSetAside(1200, 'monthly', 'biweekly')).toBe(553.85)
    expect(suggestedSetAside(1200, 'monthly', 'weekly')).toBe(276.93)
    expect(suggestedSetAside(1200, 'monthly', 'monthly')).toBeNull()
    expect(suggestedSetAside(1200, 'every-pay-period', 'biweekly')).toBeNull()
    expect(suggestedSetAside(0, 'monthly', 'biweekly')).toBeNull()
  })
})

describe('looking ahead with set-asides', () => {
  const active: BudgetPeriod = { ...period, startDate: '2026-12-01', endDate: '2026-12-14' }

  it('planning horizon does not count rent on top of the money set aside for it', () => {
    const horizon = buildPlanningHorizon({ activePayPeriod: active, templates: [rent], horizonLength: 6, startingReserves: { rent: 0 } })
    expect(horizon.periods.map((item) => item.total)).toEqual([600, 600, 600, 600, 600, 600])
    expect(horizon.totalProjectedAmount).toBe(3600)
  })

  it('next paycheck forecast counts the set-aside and leaves out what it covers', () => {
    // Next period Dec 15-28 has no rent: only the $600 set-aside.
    const forecast = buildForecast({ period: { ...active, income: 2000 }, templates: [rent], expectedIncome: 2000, startingReserves: {} })
    expect(forecast.scheduledBillTotal).toBe(600)
    expect(forecast.projectedLeft).toBe(1400)
    // A period with rent due and $600 already saved: 1,200 rent − 1,200 covered + 600 set aside.
    const rentWeek = buildForecast({ period: { ...active, startDate: '2026-12-15', endDate: '2026-12-28', income: 2000 }, templates: [rent], expectedIncome: 2000, startingReserves: { rent: 600 } })
    expect(rentWeek.coveredBySetAside).toBe(1200)
    expect(rentWeek.scheduledBillTotal).toBe(600)
  })

  it('next paycheck forecast with carryover lets set-aside money pay the carried bill', () => {
    // $600 saved earlier, $600 set aside now, rent of $1,200 still unpaid and carried into a period with no rent due.
    const templates = [{ ...rent, setAsideSaved: 600 }]
    const unpaid = bill({ id: 'r', amount: 1200, dueDate: '2026-12-01', templateId: 'rent' })
    const setAside = expense({ id: 's', amount: 600, setAsideForTemplateId: 'rent' })
    const reserves = readSetAsideReserves(closeSetAsideReserves(templates, [unpaid], [setAside], new Set(['r'])))
    expect(reserves).toEqual({ rent: 1200 })
    const forecast = buildForecast({ period: { ...active, income: 2000 }, templates, unpaidBills: [unpaid], expectedIncome: 2000, includeCarryover: true, startingReserves: reserves })
    expect(forecast.potentialCarryoverTotal).toBe(1200)
    expect(forecast.potentialCarryoverCharged).toBe(0)
    expect(forecast.projectedLeft).toBe(1400)
  })

  it('a paused Repeating items item sets nothing aside, now or in the forecast', () => {
    const paused = { ...rent, isActive: false }
    const generated = generateRecurringItems({ templates: [paused], period: { ...active, income: 2000 } })
    expect(generated.expenses).toEqual([])
    const forecast = buildForecast({ period: { ...active, income: 2000 }, templates: [paused], expectedIncome: 2000, startingReserves: {} })
    expect(forecast.scheduledBillTotal).toBe(0)
    expect(forecast.projectedLeft).toBe(2000)
    const horizon = buildPlanningHorizon({ activePayPeriod: active, templates: [paused, template({ id: 'net', amount: 80 })], horizonLength: 3, startingReserves: {} })
    expect(horizon.setAsidesTotal).toBe(0)
  })
})
