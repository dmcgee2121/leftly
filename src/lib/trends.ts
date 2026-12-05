// Trends and habits (LFT-032). Looks across archived pay periods (plus the current one's spending)
// for streaks, categories that are moving, which weekdays you spend on, and places you spend repeatedly.
// Everything is worked out on the phone from data already saved; nothing new is stored.

import { parseDateOnly } from './dateOnly'
import type { Bill, Expense, PayPeriodSnapshot } from '../types/budget'

export const TREND_PERIODS = 6
const MIN_CATEGORY_CHANGE = 20 // dollars
const MIN_CATEGORY_PERCENT = 15

export type PeriodLeftover = { id: string; label: string; leftover: number }

export type CategoryMove = {
  category: string
  latest: number
  average: number
  change: number
  direction: 'up' | 'down'
}

export type WeekdayHabit = { weekday: number; label: string; total: number; count: number }

export type RepeatSpot = { name: string; count: number; total: number }

export type TrendsViewModel = {
  periodCount: number
  leftover: PeriodLeftover[]
  /** Consecutive most recent periods that ended with money left over (leftover >= 0). */
  leftoverStreak: number
  /** Consecutive most recent periods where every bill was paid on or before its due date. */
  onTimeStreak: number
  categoryMoves: CategoryMove[]
  weekdays: WeekdayHabit[]
  busiestWeekday: WeekdayHabit | null
  repeatSpots: RepeatSpot[]
  /** How many periods the habit numbers are based on (including the current one when it has spending). */
  habitPeriods: number
}

const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function cents(value: unknown, allowNegative = false) {
  return typeof value === 'number' && Number.isFinite(value) && (allowNegative || value >= 0) ? Math.round(value * 100) : 0
}

function dollars(value: number) {
  return Math.round(value) / 100
}

function realSpending(expenses: Expense[] | undefined) {
  return (Array.isArray(expenses) ? expenses : []).filter((expense) => expense && !expense.setAsideForTemplateId)
}

function billsOnTime(bills: Bill[] | undefined) {
  const list = Array.isArray(bills) ? bills.filter(Boolean) : []
  if (list.length === 0) return false
  return list.every((bill) => bill.isPaid && typeof bill.paidDate === 'string' && typeof bill.dueDate === 'string' && bill.paidDate <= bill.dueDate)
}

function streak(flags: boolean[]) {
  let count = 0
  for (let index = flags.length - 1; index >= 0; index -= 1) {
    if (!flags[index]) break
    count += 1
  }
  return count
}

function categoryTotals(expenses: Expense[]) {
  const totals = new Map<string, number>()
  for (const expense of expenses) {
    const key = (expense.category ?? 'Other') || 'Other'
    totals.set(key, (totals.get(key) ?? 0) + cents(expense.amount))
  }
  return totals
}

export function buildTrends(snapshots: PayPeriodSnapshot[], currentExpenses: Expense[] = []): TrendsViewModel {
  const everything = [...snapshots].sort((a, b) => String(a.endDate).localeCompare(String(b.endDate)))
  const ordered = everything.slice(-TREND_PERIODS)

  const leftover: PeriodLeftover[] = ordered.map((snapshot) => ({
    id: snapshot.id,
    label: snapshot.label,
    leftover: dollars(Math.round((typeof snapshot.totals?.leftover === 'number' && Number.isFinite(snapshot.totals.leftover) ? snapshot.totals.leftover : 0) * 100)),
  }))
  // Streaks look at the whole history; only the chart, categories and habits use the latest six periods.
  const leftoverStreak = streak(everything.map((snapshot) => cents(snapshot.totals?.leftover, true) >= 0))
  const onTimeStreak = streak(everything.map((snapshot) => billsOnTime(snapshot.bills)))

  // Categories: latest archived period against the average of the ones before it.
  const categoryMoves: CategoryMove[] = []
  if (ordered.length >= 2) {
    const latest = categoryTotals(realSpending(ordered[ordered.length - 1].expenses))
    const earlier = ordered.slice(0, -1).map((snapshot) => categoryTotals(realSpending(snapshot.expenses)))
    const names = new Set<string>([...latest.keys(), ...earlier.flatMap((map) => [...map.keys()])])
    for (const category of names) {
      const latestValue = latest.get(category) ?? 0
      const average = earlier.reduce((sum, map) => sum + (map.get(category) ?? 0), 0) / earlier.length
      const change = latestValue - average
      const percent = average > 0 ? (Math.abs(change) / average) * 100 : 100
      if (Math.abs(change) >= MIN_CATEGORY_CHANGE * 100 && percent >= MIN_CATEGORY_PERCENT) {
        categoryMoves.push({ category, latest: dollars(latestValue), average: dollars(average), change: dollars(change), direction: change > 0 ? 'up' : 'down' })
      }
    }
    categoryMoves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
  }

  // Habits: purchases that actually happened (planned allocations from Repeating items are left out),
  // from the archived periods plus the current one.
  const habitExpenses = [...ordered.flatMap((snapshot) => realSpending(snapshot.expenses)), ...realSpending(currentExpenses)].filter((expense) => !expense.isPlanned)
  const weekdayTotals = WEEKDAY_LABELS.map((label, weekday) => ({ weekday, label, total: 0, count: 0 }))
  const spots = new Map<string, RepeatSpot>()
  for (const expense of habitExpenses) {
    const amount = cents(expense.amount)
    const parts = typeof expense.date === 'string' ? parseDateOnly(expense.date) : null
    if (parts) {
      const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()
      weekdayTotals[weekday].total += amount
      weekdayTotals[weekday].count += 1
    }
    const name = typeof expense.name === 'string' ? expense.name.trim() : ''
    if (name) {
      const key = name.toLowerCase()
      const spot = spots.get(key) ?? { name, count: 0, total: 0 }
      spot.count += 1
      spot.total += amount
      spots.set(key, spot)
    }
  }
  const weekdays = weekdayTotals.map((day) => ({ ...day, total: dollars(day.total) }))
  const busiestWeekday = weekdays.some((day) => day.count > 0) ? [...weekdays].sort((a, b) => b.total - a.total)[0] : null
  const repeatSpots = [...spots.values()]
    .filter((spot) => spot.count >= 3)
    .sort((a, b) => b.total - a.total || b.count - a.count)
    .slice(0, 5)
    .map((spot) => ({ ...spot, total: dollars(spot.total) }))

  return {
    periodCount: ordered.length,
    leftover,
    leftoverStreak,
    onTimeStreak,
    categoryMoves: categoryMoves.slice(0, 4),
    weekdays,
    busiestWeekday,
    repeatSpots,
    habitPeriods: ordered.length + (realSpending(currentExpenses).some((expense) => !expense.isPlanned) ? 1 : 0),
  }
}
