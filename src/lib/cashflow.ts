// 4-week cash flow (LFT-041). Walks forward week by week from today: your paychecks come in, bills,
// subscription renewals and everyday spending go out, and the balance is tracked along the way.
// It is an estimate built from what is already in Leftly; it never changes anything.

import { addDateOnlyDays, deriveFollowingDateOnlyRange, getInclusiveDateDuration, parseDateOnly } from './dateOnly'
import { buildRecurringPreview } from './recurring'
import { daysUntil, nextRenewal, type Subscription } from './subscriptions'
import type { Account, Bill, BudgetPeriod, Expense, PayPeriodSnapshot, RecurringItemTemplate } from '../types/budget'

export const CASHFLOW_WEEKS = 4
const SPENDING_LOOKBACK_PERIODS = 3
const SUBSCRIPTION_MATCH_DAYS = 3

export type CashFlowEvent = { id: string; kind: 'income' | 'bill' | 'subscription'; name: string; date: string; amount: number }

export type CashFlowWeek = {
  index: number
  start: string
  end: string
  income: number
  bills: number
  subscriptions: number
  spending: number
  /** Money in minus money out for the week. */
  net: number
  /** Balance at the end of the week. When there is no starting balance this is the change since today. */
  endBalance: number
  /** The lowest the balance gets on any day inside the week (a bill can land before payday). */
  lowBalance: number
  events: CashFlowEvent[]
}

export type CashFlowViewModel = {
  available: boolean
  unavailableReason?: string
  /** True when the starting point comes from the checking and cash accounts; false when it starts from zero. */
  hasStartingBalance: boolean
  startingBalance: number
  weeks: CashFlowWeek[]
  lowest: { week: number; balance: number } | null
  endBalance: number
  goesNegative: boolean
  dailySpending: number
}

function cents(value: number) {
  return Math.round((Number.isFinite(value) ? value : 0) * 100)
}

function dollars(value: number) {
  return value / 100
}

/** Checking and cash accounts, the money you can spend. Null when none are set up. */
export function spendableBalance(accounts: Account[]): number | null {
  const spendable = accounts.filter((account) => account.kind === 'checking' || account.kind === 'cash')
  if (spendable.length === 0) return null
  return dollars(spendable.reduce((sum, account) => sum + cents(account.balance), 0))
}

export const BALANCE_STALE_DAYS = 3

/** How old the checking and cash balances are. `days` is null when a balance has no date. */
export function spendableBalanceAge(accounts: Account[], today: string): { days: number | null; oldestOn: string | null } | null {
  const spendable = accounts.filter((account) => account.kind === 'checking' || account.kind === 'cash')
  if (spendable.length === 0) return null
  const dates = spendable.map((account) => account.balanceUpdatedOn).filter((value) => parseDateOnly(value))
  if (dates.length < spendable.length) return { days: null, oldestOn: null }
  const oldestOn = [...dates].sort()[0]
  const days = daysUntil(today, oldestOn)
  return { days: days === null ? null : Math.max(0, days), oldestOn }
}

/** Average daily everyday spending (not set-asides or planned entries) from the last few finished periods, or this one. */
export function estimateDailySpending(params: {
  snapshots: PayPeriodSnapshot[]
  period: Pick<BudgetPeriod, 'startDate'> | null
  expenses: Expense[]
  today: string
  /** Tracked subscriptions are forecast on their own, so charges with the same name are left out of everyday spending. */
  subscriptions?: Subscription[]
}): number {
  const subscriptionNames = new Set((params.subscriptions ?? []).filter((subscription) => subscription.active).map((subscription) => normalizeName(subscription.name)))
  const real = (list: Expense[] | undefined) =>
    (Array.isArray(list) ? list : []).filter((expense) => expense && !expense.setAsideForTemplateId && !expense.isPlanned && !subscriptionNames.has(normalizeName(String(expense.name ?? ''))))
  const recent = [...params.snapshots].sort((a, b) => String(a.endDate).localeCompare(String(b.endDate))).slice(-SPENDING_LOOKBACK_PERIODS)
  let totalCents = 0
  let days = 0
  for (const snapshot of recent) {
    const duration = getInclusiveDateDuration(snapshot.startDate, snapshot.endDate)
    if (!duration || duration < 1) continue
    totalCents += real(snapshot.expenses).reduce((sum, expense) => sum + cents(expense.amount), 0)
    days += duration
  }
  if (days > 0) return dollars(Math.round(totalCents / days))
  if (params.period) {
    const elapsed = daysUntil(params.today, params.period.startDate)
    const daysIn = elapsed === null ? 0 : elapsed + 1
    if (daysIn >= 3) {
      return dollars(Math.round(real(params.expenses).reduce((sum, expense) => sum + cents(expense.amount), 0) / daysIn))
    }
  }
  return 0
}

function normalizeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function buildCashFlow(params: {
  today: string
  period: BudgetPeriod | null
  bills: Bill[]
  templates: RecurringItemTemplate[]
  subscriptions: Subscription[]
  startingBalance: number | null
  dailySpending: number
}): CashFlowViewModel {
  const empty = (reason: string): CashFlowViewModel => ({
    available: false,
    unavailableReason: reason,
    hasStartingBalance: false,
    startingBalance: 0,
    weeks: [],
    lowest: null,
    endBalance: 0,
    goesNegative: false,
    dailySpending: 0,
  })
  if (!params.period) return empty('Set up your paycheck first so Leftly knows when money comes in.')
  if (!parseDateOnly(params.today)) return empty('Today\'s date could not be read.')

  const windowStart = params.today
  const windowEnd = addDateOnlyDays(params.today, CASHFLOW_WEEKS * 7 - 1) as string
  const events: CashFlowEvent[] = []

  // Paychecks: the start of each following pay period that falls inside the window.
  const pay = params.period.baseIncome ?? params.period.income
  const duration = getInclusiveDateDuration(params.period.startDate, params.period.endDate)
  const paydays: string[] = []
  if (duration && duration > 0 && pay > 0) {
    let previous = { endDate: params.period.endDate }
    for (let count = 0; count < 12; count += 1) {
      const next = deriveFollowingDateOnlyRange(previous, duration)
      if (!next || next.startDate > windowEnd) break
      if (next.startDate >= windowStart) {
        paydays.push(next.startDate)
        events.push({ id: `income-${next.startDate}`, kind: 'income', name: 'Paycheck', date: next.startDate, amount: pay })
      }
      previous = { endDate: next.endDate }
    }
  }

  // Bills already in Leftly that are unpaid. Overdue ones count in the first week.
  for (const bill of params.bills) {
    if (bill.isPaid) continue
    const date = bill.dueDate < windowStart ? windowStart : bill.dueDate
    if (!parseDateOnly(bill.dueDate) || date > windowEnd) continue
    events.push({ id: `bill-${bill.id}`, kind: 'bill', name: bill.name, date, amount: bill.amount })
  }

  // Bill Plan items for the pay periods after this one (this period's are already bills once applied).
  if (duration && duration > 0) {
    let previous = { endDate: params.period.endDate }
    for (let count = 0; count < 12; count += 1) {
      const next = deriveFollowingDateOnlyRange(previous, duration)
      if (!next || next.startDate > windowEnd) break
      const futurePeriod: BudgetPeriod = { ...params.period, startDate: next.startDate, endDate: next.endDate }
      for (const item of buildRecurringPreview({ templates: params.templates, period: futurePeriod }).bills) {
        if (item.dateLabel >= windowStart && item.dateLabel <= windowEnd) {
          events.push({ id: `plan-${item.templateId}-${item.dateLabel}`, kind: 'bill', name: item.name, date: item.dateLabel, amount: item.amount })
        }
      }
      previous = { endDate: next.endDate }
    }
  }

  // Subscription renewals, unless a bill with the same name is already counted for that renewal (within a few days).
  const countedBills = events.filter((event) => event.kind === 'bill').map((event) => ({ name: normalizeName(event.name), date: event.date, used: false }))
  // Bills already paid are in your balance, so they are not subtracted again, but they do cover a matching renewal.
  for (const bill of params.bills) {
    if (bill.isPaid && parseDateOnly(bill.dueDate) && bill.dueDate >= windowStart && bill.dueDate <= windowEnd) {
      countedBills.push({ name: normalizeName(bill.name), date: bill.dueDate, used: false })
    }
  }
  const matchesCountedBill = (name: string, date: string) => {
    const key = normalizeName(name)
    const match = countedBills.find((bill) => !bill.used && bill.name === key && Math.abs(daysUntil(bill.date, date) ?? 99) <= SUBSCRIPTION_MATCH_DAYS)
    if (match) match.used = true
    return Boolean(match)
  }
  for (const subscription of params.subscriptions) {
    if (!subscription.active) continue
    let date = nextRenewal(subscription, windowStart)
    // A weekly subscription can renew more than once inside the window.
    for (let guard = 0; date && date <= windowEnd && guard < 6; guard += 1) {
      if (!matchesCountedBill(subscription.name, date)) {
        events.push({ id: `sub-${subscription.id}-${date}`, kind: 'subscription', name: subscription.name, date, amount: subscription.amount })
      }
      date = subscription.cycle === 'weekly' ? addDateOnlyDays(date, 7) : null
    }
  }

  const dailyCents = Math.max(0, cents(params.dailySpending))
  const hasStartingBalance = params.startingBalance !== null
  let balance = hasStartingBalance ? cents(params.startingBalance as number) : 0
  const weeks: CashFlowWeek[] = []
  for (let index = 0; index < CASHFLOW_WEEKS; index += 1) {
    const start = addDateOnlyDays(windowStart, index * 7) as string
    const end = addDateOnlyDays(windowStart, index * 7 + 6) as string
    const weekEvents = events.filter((event) => event.date >= start && event.date <= end).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
    const sum = (kind: CashFlowEvent['kind']) => weekEvents.filter((event) => event.kind === kind).reduce((total, event) => total + cents(event.amount), 0)
    const income = sum('income')
    const bills = sum('bill')
    const subscriptions = sum('subscription')
    const spending = dailyCents * 7
    const net = income - bills - subscriptions - spending
    // Walk day by day so a bill that lands before payday shows up as a dip.
    let low = balance
    for (let day = 0; day < 7; day += 1) {
      const date = addDateOnlyDays(start, day) as string
      for (const event of weekEvents) {
        if (event.date !== date) continue
        balance += event.kind === 'income' ? cents(event.amount) : -cents(event.amount)
      }
      balance -= dailyCents
      low = Math.min(low, balance)
    }
    weeks.push({
      index,
      start,
      end,
      income: dollars(income),
      bills: dollars(bills),
      subscriptions: dollars(subscriptions),
      spending: dollars(spending),
      net: dollars(net),
      endBalance: dollars(balance),
      lowBalance: dollars(low),
      events: weekEvents,
    })
  }

  const lowestWeek = weeks.reduce((low, week) => (week.lowBalance < low.lowBalance ? week : low), weeks[0])
  return {
    available: true,
    hasStartingBalance,
    startingBalance: hasStartingBalance ? dollars(cents(params.startingBalance as number)) : 0,
    weeks,
    lowest: { week: lowestWeek.index, balance: lowestWeek.lowBalance },
    endBalance: weeks[weeks.length - 1].endBalance,
    goesNegative: hasStartingBalance && weeks.some((week) => week.lowBalance < 0),
    dailySpending: dollars(dailyCents),
  }
}
