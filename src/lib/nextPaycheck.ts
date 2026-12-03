import type { Bill, PayCadence } from '../types/budget'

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
 * - A one-time bill already dated inside the next pay period simply moves there (it was entered early).
 * - A Bill Plan bill dated inside the next pay period is left out: the Bill Plan adds it again by its date.
 * - Every other unpaid bill is only offered to carry over.
 */
export function sortUnpaidForNextPeriod(unpaidBills: readonly Bill[], next: { startDate: string; endDate: string }) {
  const movesByDate: Bill[] = []
  const offerToCarry: Bill[] = []
  for (const bill of unpaidBills) {
    const inNext = bill.dueDate >= next.startDate && bill.dueDate <= next.endDate
    if (!inNext) offerToCarry.push(bill)
    else if (bill.source !== 'recurring') movesByDate.push(bill)
  }
  return { movesByDate, offerToCarry }
}
