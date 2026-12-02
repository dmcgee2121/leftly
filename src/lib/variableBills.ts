// Bills whose amount changes each time, like power or water (LFT-057, "estimate, then confirm").
//
// A Bill Plan item can say its amount varies. Each time it is added to a pay period it uses an estimate:
// the average of the last few real amounts, or the usual amount typed in until there are any. The bill is
// marked as an estimate, and marking it paid asks for the real amount, which the next estimate learns from.

import type { Bill, RecurringItemTemplate } from '../types/budget'

/** How many recent real amounts the estimate averages. */
export const RECENT_AMOUNTS_KEPT = 3

function roundCents(value: number) {
  return Math.round(value * 100) / 100
}

export function estimateBillAmount(template: Pick<RecurringItemTemplate, 'amount' | 'amountVaries' | 'recentAmounts'>) {
  const recent = (template.recentAmounts ?? []).filter((value) => Number.isFinite(value) && value > 0)
  if (!template.amountVaries || recent.length === 0) return template.amount
  return roundCents(recent.reduce((sum, value) => sum + value, 0) / recent.length)
}

/** The Bill Plan item after a real amount came in: it keeps the last few, newest last. */
export function learnBillAmount(template: RecurringItemTemplate, amount: number): RecurringItemTemplate {
  if (!template.amountVaries || !Number.isFinite(amount) || amount <= 0) return template
  const recentAmounts = [...(template.recentAmounts ?? []), roundCents(amount)].slice(-RECENT_AMOUNTS_KEPT)
  return { ...template, recentAmounts }
}

/** A bill that still shows an estimate and is waiting for its real amount. */
export function needsRealAmount(bill: Pick<Bill, 'isEstimate' | 'isPaid'>) {
  return Boolean(bill.isEstimate) && !bill.isPaid
}
