import type { Account, Bill, Expense } from '../types/budget'

/** One line in the activity feed: money that has actually gone out (an expense, or a bill marked paid). */
export type ActivityEntry =
  | { kind: 'expense'; item: Expense; date: string; amount: number }
  | { kind: 'bill'; item: Bill; date: string; amount: number }

export type ActivityDay = { date: string; total: number; entries: ActivityEntry[] }

/** 'all' = every entry, 'none' = entries with no account, otherwise an account id. */
export type ActivityAccountFilter = string

function roundCents(value: number) {
  return Math.round(value * 100) / 100
}

function createdTime(entry: ActivityEntry) {
  const time = entry.item.createdAt ? Date.parse(entry.item.createdAt) : Number.NaN
  return Number.isFinite(time) ? time : 0
}

/**
 * Set-asides are money held back, not spent, so they never show. Planned expenses show once their date
 * arrives (today is the phone's local YYYY-MM-DD). Bills show once marked paid.
 */
export function buildActivityEntries(bills: Bill[], expenses: Expense[], today: string): ActivityEntry[] {
  return [
    ...expenses
      .filter((item) => !item.setAsideForTemplateId && !(item.isPlanned && item.date > today))
      .map((item) => ({ kind: 'expense' as const, item, date: item.date, amount: item.amount })),
    ...bills
      .filter((item) => item.isPaid)
      .map((item) => ({ kind: 'bill' as const, item, date: item.paidDate || item.dueDate, amount: item.amount })),
  ]
}

export function filterActivity(
  entries: ActivityEntry[],
  accounts: Account[],
  options: { query?: string; account?: ActivityAccountFilter },
): ActivityEntry[] {
  const query = (options.query ?? '').trim().toLowerCase()
  const account = options.account ?? 'all'
  const names = new Map(accounts.map((item) => [item.id, item.name.toLowerCase()]))
  return entries.filter((entry) => {
    const accountId = entry.item.accountId
    if (account === 'none' && accountId && names.has(accountId)) return false
    if (account !== 'all' && account !== 'none' && accountId !== account) return false
    if (!query) return true
    const haystack = [entry.item.name, entry.item.category, entry.item.notes ?? '', accountId ? names.get(accountId) ?? '' : '']
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })
}

/** Newest day first; within a day, most recently added first. */
export function groupActivityByDay(entries: ActivityEntry[]): ActivityDay[] {
  const byDay = new Map<string, ActivityEntry[]>()
  for (const entry of entries) {
    const list = byDay.get(entry.date) ?? []
    list.push(entry)
    byDay.set(entry.date, list)
  }
  return [...byDay.entries()]
    .sort(([left], [right]) => (left < right ? 1 : left > right ? -1 : 0))
    .map(([date, list]) => ({
      date,
      total: roundCents(list.reduce((sum, entry) => sum + entry.amount, 0)),
      entries: list.sort((left, right) => createdTime(right) - createdTime(left) || left.item.name.localeCompare(right.item.name)),
    }))
}
