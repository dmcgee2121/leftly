import type { Bill, BudgetPeriod, Expense, PayPeriodTotals } from '../types/budget'
import { allocateSetAsideCoverage, type SetAsideReserves } from './setAside'

// Money is added up in whole cents. Plain decimals drift (0.1 + 0.2 is 0.30000000000000004), which would
// show a budget that comes to exactly zero as "-$0.00".
function toCents(value: number) {
  return Math.round((Number.isFinite(value) ? value : 0) * 100)
}

function sumCents(values: Iterable<number>) {
  let total = 0
  for (const value of values) total += toCents(value)
  return total
}

/**
 * `reserves` is set-aside money saved in earlier pay periods (see setAside.ts). The part of a bill paid from
 * set-aside money is not charged again: the set-aside lines in the pay periods already counted it.
 */
export function calculatePayPeriodTotals(
  period: Pick<BudgetPeriod, 'income'>,
  bills: readonly Bill[],
  expenses: readonly Expense[],
  reserves: SetAsideReserves = {},
  /** Subscription renewals inside the pay period, in dollars (see subscriptionChargesInPeriod). */
  subscriptionCharges = 0,
): PayPeriodTotals {
  const totalBills = sumCents(bills.map((bill) => bill.amount))
  const paidBills = sumCents(bills.filter((bill) => bill.isPaid).map((bill) => bill.amount))
  const unpaidBills = totalBills - paidBills
  const totalExpenses = sumCents(expenses.map((expense) => expense.amount))
  const totalSetAsides = sumCents(expenses.filter((expense) => expense.setAsideForTemplateId).map((expense) => expense.amount))
  const coveredBySetAside = sumCents(allocateSetAsideCoverage(bills, expenses, reserves).values())
  const income = toCents(period.income)
  const subscriptions = toCents(subscriptionCharges)
  const safeToSpend = income - totalBills - totalExpenses + coveredBySetAside - subscriptions
  const leftover = income - unpaidBills - paidBills - totalExpenses + coveredBySetAside - subscriptions

  return {
    totalBills: totalBills / 100,
    paidBills: paidBills / 100,
    unpaidBills: unpaidBills / 100,
    totalExpenses: totalExpenses / 100,
    totalSetAsides: totalSetAsides / 100,
    coveredBySetAside: coveredBySetAside / 100,
    subscriptionCharges: subscriptions / 100,
    safeToSpend: safeToSpend / 100,
    leftover: leftover / 100,
  }
}

/**
 * How much of a finished pay period can roll into the next one.
 * `leftover` already has every unpaid bill taken out. Unpaid bills that are carried over count again in the next
 * period, so their amount is added back here; otherwise the same bill would be subtracted twice.
 * Nothing rolls over when there is no real money left.
 */
export function calculateRolloverAvailable(leftover: number, carriedUnpaidBills: number) {
  const cents = toCents(leftover) + toCents(carriedUnpaidBills)
  return cents > 0 ? cents / 100 : 0
}
