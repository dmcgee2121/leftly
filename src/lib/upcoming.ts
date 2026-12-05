// Upcoming (LFT-031). One date-ordered list of what is coming up: unpaid bills, payday,
// subscription renewals and savings goal deadlines. In-app only: no notifications, no permissions.

import { localToday } from './accounts'
import { addDateOnlyDays } from './dateOnly'
import { daysUntil, nextRenewal, type Subscription } from './subscriptions'
import type { SavingsGoal } from './goals'
import { isGoalReached } from './goals'
import type { Bill, BudgetPeriod } from '../types/budget'

/** 'next-bill' is a repeating bill due after this pay period: shown ahead of time, not counted in Money left over yet. */
export type UpcomingKind = 'bill' | 'next-bill' | 'payday' | 'subscription' | 'goal'

export type UpcomingItem = {
  id: string
  kind: UpcomingKind
  title: string
  /** YYYY-MM-DD */
  date: string
  /** Negative when overdue. */
  daysAway: number
  amount?: number
  overdue: boolean
  /** A short extra label, e.g. "Next paycheck". */
  note?: string
}

/** How far ahead the Overview card looks, and how far the full screen looks. */
export const UPCOMING_CARD_DAYS = 7
export const UPCOMING_SCREEN_DAYS = 30
/** Anything due in this many days or fewer counts as "soon". */
export const DUE_SOON_DAYS = 3

export function buildUpcoming(params: {
  bills: Bill[]
  payPeriod: Pick<BudgetPeriod, 'endDate'> | null
  subscriptions: Subscription[]
  goals: SavingsGoal[]
  windowDays: number
  today?: string
  /** repeating bills due in the next pay period (from the next paycheck forecast). */
  nextPaycheckBills?: Array<{ templateId: string; name: string; amount: number; dueDate: string }>
}): UpcomingItem[] {
  const today = params.today ?? localToday()
  const items: UpcomingItem[] = []

  for (const bill of params.bills) {
    if (bill.isPaid) continue
    const days = daysUntil(bill.dueDate, today)
    if (days === null || days > params.windowDays) continue
    items.push({ id: `bill-${bill.id}`, kind: 'bill', title: bill.name, date: bill.dueDate, daysAway: days, amount: bill.amount, overdue: days < 0 })
  }

  for (const bill of params.nextPaycheckBills ?? []) {
    const days = daysUntil(bill.dueDate, today)
    if (days === null || days < 0 || days > params.windowDays) continue
    items.push({ id: `next-${bill.templateId}-${bill.dueDate}`, kind: 'next-bill', title: bill.name, date: bill.dueDate, daysAway: days, amount: bill.amount, overdue: false, note: 'Next paycheck' })
  }

  if (params.payPeriod) {
    const payday = addDateOnlyDays(params.payPeriod.endDate, 1)
    const days = payday ? daysUntil(payday, today) : null
    if (payday && days !== null && days >= 0 && days <= params.windowDays) {
      items.push({ id: `payday-${payday}`, kind: 'payday', title: 'Next payday', date: payday, daysAway: days, overdue: false })
    }
  }

  for (const subscription of params.subscriptions) {
    if (!subscription.active) continue
    const next = nextRenewal(subscription, today)
    const days = next ? daysUntil(next, today) : null
    if (!next || days === null || days > params.windowDays) continue
    items.push({ id: `sub-${subscription.id}`, kind: 'subscription', title: `${subscription.name} renews`, date: next, daysAway: days, amount: subscription.amount, overdue: false })
  }

  for (const goal of params.goals) {
    if (!goal.targetDate || isGoalReached(goal)) continue
    const days = daysUntil(goal.targetDate, today)
    if (days === null || days < 0 || days > params.windowDays) continue
    items.push({ id: `goal-${goal.id}`, kind: 'goal', title: `${goal.name} goal date`, date: goal.targetDate, daysAway: days, overdue: false })
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
}

export function countDueSoon(items: UpcomingItem[]) {
  return items.filter((item) => item.kind === 'bill' && item.daysAway <= DUE_SOON_DAYS).length
}

export function describeDaysAway(daysAway: number) {
  if (daysAway < -1) return `${-daysAway} days overdue`
  if (daysAway === -1) return '1 day overdue'
  if (daysAway === 0) return 'Today'
  if (daysAway === 1) return 'Tomorrow'
  return `In ${daysAway} days`
}
