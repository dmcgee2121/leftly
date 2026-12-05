// Subscriptions tracker (LFT-029). A simple list of recurring charges (streaming, apps, memberships)
// so the monthly and yearly cost is visible. It does not change the budget; Repeating items does that.

import { localToday } from './accounts'
import { matchText } from './csvImport'
import type { BudgetCategory, Expense } from '../types/budget'

export type SubscriptionCycle = 'weekly' | 'monthly' | 'yearly'

export type Subscription = {
  id: string
  name: string
  amount: number
  cycle: SubscriptionCycle
  /** A renewal date (YYYY-MM-DD). It may be in the past; the next renewal is worked out from it. */
  renewsOn: string
  category?: BudgetCategory
  active: boolean
  createdAt: string
}

export const SUBSCRIPTION_CYCLES: Array<{ value: SubscriptionCycle; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

export const RENEWING_SOON_DAYS = 7

function roundCents(value: number) {
  return Math.round(value * 100) / 100
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function parseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

function toIso(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Anchor date plus n cycles. Months keep the original day where they can ("31st" lands on Feb 28, then Mar 31). */
export function addCycles(anchor: string, cycle: SubscriptionCycle, count: number): string | null {
  const start = parseDate(anchor)
  if (!start) return null
  if (cycle === 'weekly') return toIso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * count))
  const months = (cycle === 'monthly' ? 1 : 12) * count
  const target = new Date(start.getFullYear(), start.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(start.getDate(), lastDay))
  return toIso(target)
}

/** The first renewal on or after today. Returns null if the saved date is unreadable. */
export function nextRenewal(subscription: Pick<Subscription, 'renewsOn' | 'cycle'>, today: string = localToday()): string | null {
  if (!parseDate(subscription.renewsOn)) return null
  if (subscription.renewsOn >= today) return subscription.renewsOn
  for (let count = 1; count <= 1200; count += 1) {
    const candidate = addCycles(subscription.renewsOn, subscription.cycle, count)
    if (candidate && candidate >= today) return candidate
  }
  return null
}

export function daysUntil(date: string, today: string = localToday()) {
  const target = parseDate(date)
  const from = parseDate(today)
  if (!target || !from) return null
  return Math.round((Date.UTC(target.getFullYear(), target.getMonth(), target.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000)
}

export function monthlyCost(subscription: Pick<Subscription, 'amount' | 'cycle'>) {
  if (subscription.cycle === 'weekly') return (subscription.amount * 52) / 12
  if (subscription.cycle === 'yearly') return subscription.amount / 12
  return subscription.amount
}

export function summarizeSubscriptions(subscriptions: Subscription[], today: string = localToday()) {
  const active = subscriptions.filter((item) => item.active)
  const monthly = roundCents(active.reduce((sum, item) => sum + monthlyCost(item), 0))
  const renewingSoon = active
    .map((item) => ({ item, next: nextRenewal(item, today) }))
    .filter((entry): entry is { item: Subscription; next: string } => {
      if (!entry.next) return false
      const days = daysUntil(entry.next, today)
      return days !== null && days <= RENEWING_SOON_DAYS
    })
    .sort((a, b) => a.next.localeCompare(b.next))
  return {
    activeCount: active.length,
    pausedCount: subscriptions.length - active.length,
    monthly,
    yearly: roundCents(monthly * 12),
    renewingSoon,
  }
}

export function parseSubscriptionAmount(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) return null
  const value = roundCents(Number(cleaned))
  return value > 0 ? value : null
}

function isCycle(value: unknown): value is SubscriptionCycle {
  return value === 'weekly' || value === 'monthly' || value === 'yearly'
}

export function normalizeSubscriptions(value: unknown): Subscription[] {
  if (!Array.isArray(value)) return []
  const subscriptions: Subscription[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    const amount = Number(raw.amount)
    const renewsOn = typeof raw.renewsOn === 'string' ? raw.renewsOn : ''
    if (!name || !Number.isFinite(amount) || amount <= 0 || !parseDate(renewsOn)) continue
    subscriptions.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
      name,
      amount: roundCents(amount),
      cycle: isCycle(raw.cycle) ? raw.cycle : 'monthly',
      renewsOn,
      category: typeof raw.category === 'string' && raw.category ? raw.category : undefined,
      active: raw.active !== false,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    })
  }
  return subscriptions
}

export type SubscriptionCandidate = {
  key: string
  name: string
  amount: number
  cycle: SubscriptionCycle
  lastDate: string
  renewsOn: string
  category: BudgetCategory
}

function classifyInterval(days: number): SubscriptionCycle | null {
  if (days >= 6 && days <= 8) return 'weekly'
  if (days >= 27 && days <= 33) return 'monthly'
  if (days >= 355 && days <= 375) return 'yearly'
  return null
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Look through spending you already entered for the same merchant and amount repeating on a steady
 * rhythm. These are only suggestions; nothing is added until the person taps Add.
 */
export function detectSubscriptionCandidates(expenses: Expense[], existing: Subscription[], today: string = localToday()): SubscriptionCandidate[] {
  const trackedKeys = existing.map((item) => matchText(item.name)).filter(Boolean)
  const groups = new Map<string, Expense[]>()
  for (const expense of expenses) {
    if (expense.source === 'recurring' || expense.isPlanned || !parseDate(expense.date) || !(expense.amount > 0)) continue
    const merchant = matchText(expense.name)
    if (!merchant) continue
    const key = `${merchant}|${Math.round(expense.amount * 100)}`
    groups.set(key, [...(groups.get(key) ?? []), expense])
  }

  const candidates: SubscriptionCandidate[] = []
  for (const [key, items] of groups) {
    const merchant = key.split('|')[0]
    if (trackedKeys.some((tracked) => merchant.includes(tracked) || tracked.includes(merchant))) continue
    const dates = [...new Set(items.map((item) => item.date))].sort()
    if (dates.length < 2) continue
    const gaps = dates.slice(1).map((date, index) => daysUntil(date, dates[index]) ?? 0)
    const cycle = classifyInterval(median(gaps))
    if (!cycle) continue
    const latest = items.filter((item) => item.date === dates[dates.length - 1])[0]
    const renewsOn = nextRenewal({ renewsOn: addCycles(dates[dates.length - 1], cycle, 1) ?? dates[dates.length - 1], cycle }, today)
    if (!renewsOn) continue
    candidates.push({ key, name: latest.name, amount: latest.amount, cycle, lastDate: dates[dates.length - 1], renewsOn, category: latest.category })
  }
  return candidates.sort((a, b) => b.amount - a.amount).slice(0, 8)
}

export type SubscriptionCharge = { subscriptionId: string; name: string; amount: number; date: string }

/** Letters and digits in any alphabet, lower case ("X", "云音乐" and "Planet Fitness" all keep a key). */
function nameKey(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * Subscription renewals inside a pay period: they come out of that paycheck like any bill (Proposal 03).
 * Counts forward from the saved renewal date. A renewal already entered as a bill or an expense is left out so it
 * is never counted twice: each entered item covers at most ONE renewal, and only when it is the same name, or a
 * name that contains the other at the same price (to the dollar). "Apple" never covers "Apple TV" at another price.
 */
export function subscriptionChargesInPeriod(
  subscriptions: readonly Subscription[],
  period: { startDate: string; endDate: string } | null,
  entered: ReadonlyArray<{ name: string; amount?: number }> = [],
): SubscriptionCharge[] {
  if (!period) return []
  const renewals: SubscriptionCharge[] = []
  for (const subscription of subscriptions) {
    if (!subscription.active || !(subscription.amount > 0)) continue
    for (let count = 0; count < 1200; count += 1) {
      const date = addCycles(subscription.renewsOn, subscription.cycle, count)
      if (!date || date > period.endDate) break
      if (date >= period.startDate) renewals.push({ subscriptionId: subscription.id, name: subscription.name, amount: subscription.amount, date })
    }
  }
  renewals.sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name))

  const available = entered.map((item) => ({ key: nameKey(item.name), amount: item.amount, used: false }))
  const covers = (item: (typeof available)[number], renewal: SubscriptionCharge) => {
    const key = nameKey(renewal.name)
    if (item.used || !key || !item.key) return false
    if (item.key === key) return true
    // A looser match (one name inside the other) needs a few characters and the same price.
    if (key.length < 3 || item.key.length < 3) return false
    const samePrice = typeof item.amount === 'number' && Math.abs(item.amount - renewal.amount) < 1
    return samePrice && (item.key.includes(key) || key.includes(item.key))
  }
  return renewals.filter((renewal) => {
    const match = available.find((item) => covers(item, renewal))
    if (!match) return true
    match.used = true
    return false
  })
}
