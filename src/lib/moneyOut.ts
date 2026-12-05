import type { Account, Bill, Expense } from '../types/budget'
import type { SubscriptionCharge } from './subscriptions'

/**
 * One Money Out list for the pay period (Proposal 03, release 2): every bill, saving-up entry, expense and
 * subscription renewal, like the Money Out part of a paycheck spreadsheet.
 * `counts` is what the line takes out of this paycheck. It is the amount, except for a bill partly or fully
 * paid from money saved in an earlier paycheck. The counts of all lines add up to the Overview's money out.
 */
export type MoneyOutLine =
  | { kind: 'bill'; key: string; name: string; amount: number; counts: number; covered: number; date: string; item: Bill }
  | { kind: 'set-aside'; key: string; name: string; amount: number; counts: number; date: string; item: Expense }
  | { kind: 'spending'; key: string; name: string; amount: number; counts: number; date: string; item: Expense }
  | { kind: 'subscription'; key: string; name: string; amount: number; counts: number; date: string; charge: SubscriptionCharge }

export type MoneyOutFilter = 'all' | 'bills' | 'spending' | 'subscriptions'

export type MoneyOutGroup = { id: 'bills' | 'spending' | 'subscriptions'; label: string; total: number; lines: MoneyOutLine[] }

export const MONEY_OUT_FILTERS: Array<{ value: MoneyOutFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'bills', label: 'Bills' },
  { value: 'spending', label: 'Spending' },
  { value: 'subscriptions', label: 'Subscriptions' },
]

function toCents(value: number) {
  return Math.round(value * 100)
}

/** Adds money in whole cents, so a long list never drifts by a cent. */
export function sumCounts(lines: readonly MoneyOutLine[]) {
  return lines.reduce((sum, line) => sum + toCents(line.counts), 0) / 100
}

function byDateThenName(left: MoneyOutLine, right: MoneyOutLine) {
  return left.date.localeCompare(right.date) || left.name.localeCompare(right.name) || left.key.localeCompare(right.key)
}

export function buildMoneyOutLines(
  bills: readonly Bill[],
  expenses: readonly Expense[],
  charges: readonly SubscriptionCharge[],
  coverage: ReadonlyMap<string, number> = new Map(),
): MoneyOutLine[] {
  const lines: MoneyOutLine[] = []
  for (const bill of bills) {
    const covered = Math.min(Math.max(0, coverage.get(bill.id) ?? 0), bill.amount)
    lines.push({
      kind: 'bill',
      key: `bill:${bill.id}`,
      name: bill.name,
      amount: bill.amount,
      counts: (toCents(bill.amount) - toCents(covered)) / 100,
      covered,
      date: bill.dueDate,
      item: bill,
    })
  }
  for (const expense of expenses) {
    const kind = expense.setAsideForTemplateId ? ('set-aside' as const) : ('spending' as const)
    lines.push({ kind, key: `expense:${expense.id}`, name: expense.name, amount: expense.amount, counts: expense.amount, date: expense.date, item: expense })
  }
  for (const charge of charges) {
    lines.push({
      kind: 'subscription',
      key: `subscription:${charge.subscriptionId}:${charge.date}`,
      name: charge.name,
      amount: charge.amount,
      counts: charge.amount,
      date: charge.date,
      charge,
    })
  }
  return lines.sort(byDateThenName)
}

function filterOf(line: MoneyOutLine): Exclude<MoneyOutFilter, 'all'> {
  if (line.kind === 'bill' || line.kind === 'set-aside') return 'bills'
  if (line.kind === 'spending') return 'spending'
  return 'subscriptions'
}

/** Search looks at the name, category, notes and account; the filter keeps one kind of line. */
export function filterMoneyOut(
  lines: readonly MoneyOutLine[],
  accounts: readonly Pick<Account, 'id' | 'name'>[],
  options: { filter?: MoneyOutFilter; query?: string } = {},
): MoneyOutLine[] {
  const filter = options.filter ?? 'all'
  const query = (options.query ?? '').trim().toLowerCase()
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]))
  return lines.filter((line) => {
    if (filter !== 'all' && filterOf(line) !== filter) return false
    if (!query) return true
    const fields =
      line.kind === 'subscription'
        ? [line.name, 'subscription']
        : [line.name, line.item.category, line.item.notes, line.item.accountId ? accountNames.get(line.item.accountId) : undefined]
    return fields.some((field) => typeof field === 'string' && field.toLowerCase().includes(query))
  })
}

/** Lines grouped like the sheet: Bills (with saving up), Spending, Subscriptions. Empty groups are left out. */
export function groupMoneyOut(lines: readonly MoneyOutLine[]): MoneyOutGroup[] {
  const groups: MoneyOutGroup[] = [
    { id: 'bills', label: 'Bills', total: 0, lines: [] },
    { id: 'spending', label: 'Spending', total: 0, lines: [] },
    { id: 'subscriptions', label: 'Subscriptions', total: 0, lines: [] },
  ]
  for (const line of lines) {
    groups.find((group) => group.id === filterOf(line))?.lines.push(line)
  }
  return groups
    .filter((group) => group.lines.length > 0)
    .map((group) => ({ ...group, total: sumCounts(group.lines) }))
}

/** The small date line under a name. A paid bill shows when it was paid (or just "Paid"), never its due date as if it were the paid date. */
export function sheetLineDateLabel(line: MoneyOutLine, formatDate: (value: string) => string) {
  if (line.kind === 'subscription') return `Renews ${formatDate(line.date)}`
  if (line.kind === 'bill') {
    if (line.item.isPaid) return line.item.paidDate ? `Paid ${formatDate(line.item.paidDate)}` : 'Paid'
    return `Due ${formatDate(line.date)}`
  }
  return formatDate(line.date)
}
