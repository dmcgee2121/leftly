import type { Bill, BudgetPeriod, Expense, PayCadence, RecurringItemTemplate } from '../types/budget'
import { generateRecurringItems, getRecurringPeriodKey } from './recurring'
import { closeSetAsideReserves } from './setAside'

// Starting the next paycheck (Proposal 03, release 3). Nothing is copied blindly: repeating items land by their
// date, one-time items never repeat, and unpaid bills are only offered to carry over.

function parse(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function format(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

function addDays(value: string, days: number) {
  const date = parse(value)
  date.setDate(date.getDate() + days)
  return format(date)
}

/** One calendar month after a date, kept inside the month (Jan 31 → Feb 28). */
function addMonth(value: string) {
  const date = parse(value)
  const day = date.getDate()
  const target = new Date(date.getFullYear(), date.getMonth() + 1, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDay))
  return format(target)
}

/** The next pay period starts the day after this one ends and has the usual length for the cadence. */
export function suggestNextPeriodDates(period: { cadence: PayCadence; endDate: string }) {
  const startDate = addDays(period.endDate, 1)
  const endDate =
    period.cadence === 'weekly' ? addDays(startDate, 6) : period.cadence === 'biweekly' ? addDays(startDate, 13) : addDays(addMonth(startDate), -1)
  return { startDate, endDate }
}

/**
 * Sorts this paycheck's unpaid bills for the next one.
 * - A bill already dated inside the next pay period moves there (entered early, or its date was changed).
 *   A repeating bill keeps its link, so Repeating items does not add a second copy for the same date.
 * - Every other unpaid bill is only offered to carry over.
 */
export function sortUnpaidForNextPeriod(unpaidBills: readonly Bill[], next: { startDate: string; endDate: string }) {
  const movesByDate: Bill[] = []
  const offerToCarry: Bill[] = []
  for (const bill of unpaidBills) {
    if (bill.dueDate >= next.startDate && bill.dueDate <= next.endDate) movesByDate.push(bill)
    else offerToCarry.push(bill)
  }
  return { movesByDate, offerToCarry }
}

function getBillDedupKey(bill: Bill) {
  const templateKey = bill.templateId ? `template:${bill.templateId}` : `name:${bill.name.trim().toLowerCase()}`
  const amountKey = `amount:${bill.amount.toFixed(2)}`
  const categoryKey = `category:${bill.category}`
  const dueDateKey = `due:${bill.dueDate || ''}`
  return [templateKey, amountKey, categoryKey, dueDateKey].join('|')
}

function cloneBillForCarryover(bill: Bill, sourcePayPeriodId: string): Bill {
  return {
    ...bill,
    id: crypto.randomUUID(),
    isPaid: false,
    paidDate: null,
    carriedOverFromPayPeriodId: sourcePayPeriodId,
    notes: 'Carried over from previous pay period',
  }
}

function mergeBillsForNewPeriod(existingBills: Bill[], carriedBills: Bill[]) {
  const merged: Bill[] = []
  const seen = new Set<string>()

  for (const bill of existingBills) {
    const key = getBillDedupKey(bill)
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    merged.push(bill)
  }

  for (const bill of carriedBills) {
    const key = getBillDedupKey(bill)
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    merged.push(bill)
  }

  return merged
}

/**
 * What the next pay period starts with (Proposal 03, release 3). Used both to start it and to preview its
 * money left over, so the preview always matches. Nothing is copied blindly: paid bills stay with the closed
 * pay period, unpaid bills dated inside the next one move there, and others come only if chosen to carry over.
 */
export function buildNextPeriodItems(params: {
  bills: Bill[]
  expenses: Expense[]
  templates: RecurringItemTemplate[]
  period: BudgetPeriod
  sourcePeriodKey: string
  carryoverBills: Bill[]
  generateRecurring: boolean
  skipKeys?: string[]
}) {
  const periodKey = getRecurringPeriodKey(params.period)
  const { movesByDate } = sortUnpaidForNextPeriod(params.bills.filter((bill) => !bill.isPaid), params.period)
  // A repeating bill that moves keeps its link and now belongs to the new pay period, so Repeating items
  // does not add a second copy for the same date.
  const moved = movesByDate.map((bill) => (bill.source === 'recurring' && bill.templateId ? { ...bill, generatedForPeriodId: periodKey } : bill))
  const carriedBills = params.carryoverBills.map((bill) => cloneBillForCarryover(bill, params.sourcePeriodKey))
  // Set-aside money left after this pay period's bills moves on with each Repeating item. Bills that move on
  // unpaid (carried over, or dated in the new pay period) did not use it.
  const unpaidMovingIds = new Set([...params.carryoverBills.map((bill) => bill.id), ...movesByDate.map((bill) => bill.id)])
  const closedTemplates = closeSetAsideReserves(params.templates, params.bills, params.expenses, unpaidMovingIds)

  if (!params.generateRecurring) {
    return { bills: mergeBillsForNewPeriod(moved, carriedBills), expenses: [] as Expense[], templates: closedTemplates }
  }

  const generated = generateRecurringItems({
    templates: closedTemplates,
    period: params.period,
    existingBills: moved,
    existingExpenses: [],
    skip: new Set(params.skipKeys ?? []),
  })
  return {
    bills: mergeBillsForNewPeriod([...moved, ...carriedBills], generated.bills.slice(moved.length)),
    expenses: generated.expenses,
    templates: generated.templates,
  }
}
