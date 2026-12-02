import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals, calculateRolloverAvailable } from '../src/lib/budgetMath'
import { bill, expense, period } from './fixtures'

describe('pay period totals are exact to the cent', () => {
  it('a budget that comes to exactly zero is zero, not -0.00', () => {
    const totals = calculatePayPeriodTotals(
      { ...period, income: 1000.1 },
      [bill({ id: 'a', amount: 333.37 }), bill({ id: 'b', amount: 333.37 }), bill({ id: 'c', amount: 333.36 })],
      [],
    )
    expect(totals.safeToSpend).toBe(0)
    expect(Object.is(totals.safeToSpend, -0)).toBe(false)
    expect(totals.totalBills).toBe(1000.1)
  })

  it('adds many small amounts without drifting', () => {
    const expenses = Array.from({ length: 30 }, (_, index) => expense({ id: `e${index}`, amount: 0.1 }))
    const totals = calculatePayPeriodTotals({ ...period, income: 10 }, [], expenses)
    expect(totals.totalExpenses).toBe(3)
    expect(totals.safeToSpend).toBe(7)
  })

  it('set-asides are part of expenses and are also reported on their own', () => {
    const totals = calculatePayPeriodTotals({ ...period, income: 500 }, [], [expense({ amount: 20.2 }), expense({ id: 's', amount: 100.1, setAsideForTemplateId: 't1' })])
    expect(totals.totalSetAsides).toBe(100.1)
    expect(totals.totalExpenses).toBe(120.3)
    expect(totals.safeToSpend).toBe(379.7)
  })
})

describe('rolling a pay period into the next one', () => {
  it('rolls over the leftover when no unpaid bill is carried', () => {
    expect(calculateRolloverAvailable(500, 0)).toBe(500)
  })

  it('does not subtract a carried-over unpaid bill twice', () => {
    // Income 1000, expenses 300, one unpaid bill of 200: leftover is 500, but the real cash is 700.
    // The 200 bill is counted again next period, so 700 must roll over (not 500).
    expect(calculateRolloverAvailable(500, 200)).toBe(700)
  })

  it('can roll over when carried bills turn a negative leftover into real cash', () => {
    expect(calculateRolloverAvailable(-100, 300)).toBe(200)
  })

  it('never rolls over a negative amount', () => {
    expect(calculateRolloverAvailable(-250, 0)).toBe(0)
    expect(calculateRolloverAvailable(-250, 100)).toBe(0)
  })

  it('keeps cents exact', () => {
    expect(calculateRolloverAvailable(0.1, 0.2)).toBe(0.3)
  })
})
