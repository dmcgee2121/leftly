// Set-aside money (LFT-053, "Option A").
//
// A Bill Plan bill can have money set aside every pay period (for example $600 from each paycheck for a
// $1,200 rent). That money builds up in a reserve, and when the bill comes due it is paid from the reserve
// first. Only the part the reserve cannot cover comes out of that paycheck.
//
// Without this, a paycheck that had rent due was charged twice: once for its own set-aside and once for
// the full bill.
//
// The reserve from earlier pay periods is kept on the Bill Plan item (`setAsideSaved`). Each pay period's
// own set-aside line adds to it, and the period's bills take from it. When a pay period ends,
// `closeSetAsideReserves` works out what is left and stores it for the next one.

import type { Bill, Expense, PayCadence, RecurringFrequency, RecurringItemTemplate } from '../types/budget'

/** Money already saved, per Bill Plan item id, from pay periods that have ended. */
export type SetAsideReserves = Record<string, number>

function toCents(value: number | undefined) {
  return Math.round((Number.isFinite(value) ? (value as number) : 0) * 100)
}

export function readSetAsideReserves(templates: readonly Pick<RecurringItemTemplate, 'id' | 'setAsideSaved'>[]): SetAsideReserves {
  const reserves: SetAsideReserves = {}
  for (const template of templates) {
    if ((template.setAsideSaved ?? 0) > 0) reserves[template.id] = template.setAsideSaved as number
  }
  return reserves
}

/** Money set aside in this pay period, per Bill Plan item id, in cents. */
function setAsidesThisPeriod(expenses: readonly Expense[]) {
  const byTemplate = new Map<string, number>()
  for (const expense of expenses) {
    if (!expense.setAsideForTemplateId) continue
    byTemplate.set(expense.setAsideForTemplateId, (byTemplate.get(expense.setAsideForTemplateId) ?? 0) + toCents(expense.amount))
  }
  return byTemplate
}

/**
 * How much of each bill is paid from set-aside money, in dollars, keyed by bill id.
 * The reserve for a Bill Plan item is what was saved before this pay period plus what is set aside in it.
 * Bills are paid from it in due-date order; a bill is never covered beyond its own amount.
 */
export function allocateSetAsideCoverage(bills: readonly Bill[], expenses: readonly Expense[], reserves: SetAsideReserves = {}) {
  const pool = setAsidesThisPeriod(expenses)
  for (const [templateId, saved] of Object.entries(reserves)) {
    pool.set(templateId, (pool.get(templateId) ?? 0) + toCents(saved))
  }

  const coverage = new Map<string, number>()
  const ordered = bills
    .filter((bill) => bill.templateId && (pool.get(bill.templateId) ?? 0) > 0)
    .sort((left, right) => left.dueDate.localeCompare(right.dueDate) || left.id.localeCompare(right.id))
  for (const bill of ordered) {
    const templateId = bill.templateId as string
    const available = pool.get(templateId) ?? 0
    const covered = Math.min(Math.max(0, toCents(bill.amount)), available)
    if (covered <= 0) continue
    coverage.set(bill.id, covered / 100)
    pool.set(templateId, available - covered)
  }
  return coverage
}

export function totalSetAsideCoverage(coverage: Map<string, number>) {
  let cents = 0
  for (const value of coverage.values()) cents += toCents(value)
  return cents / 100
}

/**
 * The reserve each Bill Plan item carries into the next pay period.
 * Bills that are being carried over unpaid did not use the money, so it stays in the reserve for them.
 * Returns the same templates with `setAsideSaved` brought up to date.
 */
export function closeSetAsideReserves(
  templates: readonly RecurringItemTemplate[],
  bills: readonly Bill[],
  expenses: readonly Expense[],
  carriedOverBillIds: ReadonlySet<string> = new Set(),
): RecurringItemTemplate[] {
  const reserves = readSetAsideReserves(templates)
  const coverage = allocateSetAsideCoverage(bills, expenses, reserves)
  const added = setAsidesThisPeriod(expenses)
  const used = new Map<string, number>()
  for (const bill of bills) {
    if (!bill.templateId || carriedOverBillIds.has(bill.id)) continue
    const covered = toCents(coverage.get(bill.id))
    if (covered > 0) used.set(bill.templateId, (used.get(bill.templateId) ?? 0) + covered)
  }

  return templates.map((template) => {
    const before = toCents(template.setAsideSaved)
    const after = Math.max(0, before + (added.get(template.id) ?? 0) - (used.get(template.id) ?? 0))
    if (after === before) return template
    return { ...template, setAsideSaved: after > 0 ? after / 100 : undefined }
  })
}

const PAYCHECKS_PER_YEAR: Record<PayCadence, number> = { weekly: 52, biweekly: 26, monthly: 12 }
const BILLS_PER_YEAR: Partial<Record<RecurringFrequency, number>> = { weekly: 52, biweekly: 26, monthly: 12 }

/**
 * What to set aside each paycheck so the bill is fully covered when it comes due, e.g. a $1,200 monthly rent
 * on a biweekly paycheck needs $553.85 (1,200 × 12 ÷ 26). Null when it does not apply.
 */
export function suggestedSetAside(amount: number, frequency: RecurringFrequency, cadence: PayCadence | null | undefined) {
  const billsPerYear = BILLS_PER_YEAR[frequency]
  if (!cadence || !billsPerYear || !Number.isFinite(amount) || amount <= 0) return null
  const perPaycheck = Math.ceil((amount * billsPerYear * 100) / PAYCHECKS_PER_YEAR[cadence]) / 100
  return perPaycheck < amount ? perPaycheck : null
}
