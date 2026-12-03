import { describe, expect, it } from 'vitest'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { subscriptionChargesInPeriod, type Subscription } from '../src/lib/subscriptions'
import { allocateSetAsideCoverage } from '../src/lib/setAside'
import type { Bill, Expense } from '../src/types/budget'

// A real paycheck checked against the person's own spreadsheet (Proposal 03). Amounts are real; names are generic.
const period = { cadence: 'biweekly' as const, startDate: '2026-12-04', endDate: '2026-12-17', income: 2200.34 }
const bill = (id: string, amount: number, dueDate: string, templateId?: string): Bill => ({ id, name: id, amount, dueDate, isPaid: true, category: 'Other / Misc', templateId })
const spend = (id: string, amount: number, setAsideFor?: string): Expense => ({ id, name: id, amount, date: '2026-12-04', category: 'Other / Misc', ...(setAsideFor ? { setAsideForTemplateId: setAsideFor, isPlanned: true } : {}) })
const sub = (id: string, amount: number, renewsOn: string): Subscription => ({ id, name: id, amount, cycle: 'monthly', renewsOn, active: true, createdAt: '2026-12-01T00:00:00Z' })

const subscriptions = [sub('Gym', 25.4, '2026-12-17'), sub('Cloud storage', 2.13, '2026-12-09'), sub('VPN', 12.83, '2026-12-05')]
const everyday = [100, 7.66, 7.8, 17.38, 24.6, 20.22, 76.46, 75].map((amount, index) => spend(`Spend ${index}`, amount))
const setAsides = [spend('Rent set-aside', 525, 'rent'), spend('Car set-aside', 309.5, 'car')]

function moneyLeft(bills: Bill[], expenses: Expense[]) {
  const charges = subscriptionChargesInPeriod(subscriptions, period, [...bills, ...expenses])
  return calculatePayPeriodTotals(period, bills, expenses, {}, charges.reduce((sum, charge) => sum + charge.amount, 0)).safeToSpend
}

describe('the paycheck matches the spreadsheet', () => {
  it('counts the three subscriptions renewing in the pay period', () => {
    expect(subscriptionChargesInPeriod(subscriptions, period).map((charge) => charge.amount)).toEqual([12.83, 2.13, 25.4])
  })

  it('as entered: the four differences explain the gap to the sheet', () => {
    const bills = [bill('Game', 26.45, '2026-12-04'), bill('Kid', 500, '2026-12-04', 'kid'), bill('Utilities', 89.4, '2026-12-12'), bill('Phone', 111.82, '2026-12-15')]
    const expenses = [...everyday, spend('Gas', 50), ...setAsides, spend('Kid set-aside', 249.99, 'kid')]
    expect(totalCovered(bills, expenses)).toBe(249.99)
    // Sheet: $580.50. Kid entered as $500 a paycheck (+$250), a phone bill not on the sheet (+$111.82), gas one cent off.
    expect(moneyLeft(bills, expenses)).toBe(218.69)
    expect(Math.round((580.5 - 250 - 111.82 + 0.01) * 100) / 100).toBe(218.69)
  })

  it('entered the way the sheet has it: $580.50 exactly', () => {
    const bills = [bill('Game', 26.45, '2026-12-04'), bill('Kid', 250, '2026-12-04'), bill('Utilities', 89.4, '2026-12-12')]
    const expenses = [...everyday, spend('Gas', 50.01), ...setAsides]
    expect(moneyLeft(bills, expenses)).toBe(580.5)
  })

  it('a subscription already entered as an expense is not counted twice', () => {
    const expenses = [spend('VPN', 12.83)]
    expect(subscriptionChargesInPeriod(subscriptions, period, expenses).map((charge) => charge.name)).toEqual(['Cloud storage', 'Gym'])
  })

  it('a weekly subscription counts every week it renews in the pay period; paused ones never', () => {
    const weekly = { ...sub('Paper', 3, '2026-12-01'), cycle: 'weekly' as const }
    const paused = { ...sub('Old', 9, '2026-12-10'), active: false }
    expect(subscriptionChargesInPeriod([weekly, paused], period).map((charge) => charge.date)).toEqual(['2026-12-08', '2026-12-15'])
  })

  it('one entered payment covers one renewal, not every renewal of that subscription', () => {
    const weekly = { ...sub('Paper', 3, '2026-12-01'), cycle: 'weekly' as const }
    const charges = subscriptionChargesInPeriod([weekly], period, [spend('Paper', 3)])
    expect(charges.map((charge) => charge.date)).toEqual(['2026-12-15'])
  })

  it('short and non-Latin names match exactly, so they are not counted twice', () => {
    const short = sub('X', 8, '2026-12-10')
    const music = sub('云音乐', 4.99, '2026-12-11')
    expect(subscriptionChargesInPeriod([short, music], period, [spend('X', 8), spend('云音乐', 4.99)])).toEqual([])
    expect(subscriptionChargesInPeriod([short, music], period)).toHaveLength(2)
  })

  it('a different purchase with a similar name does not cancel a renewal', () => {
    const tv = sub('Apple TV', 9.99, '2026-12-10')
    expect(subscriptionChargesInPeriod([tv], period, [spend('Apple', 1.29)])).toHaveLength(1)
    // Same price and a name that contains it: that is the renewal, entered by hand.
    expect(subscriptionChargesInPeriod([tv], period, [spend('Apple TV+ monthly', 9.99)])).toHaveLength(0)
  })
})

function totalCovered(bills: Bill[], expenses: Expense[]) {
  let total = 0
  for (const value of allocateSetAsideCoverage(bills, expenses).values()) total += value
  return Math.round(total * 100) / 100
}
