import { localToday } from './accounts'
import { FALLBACK_CATEGORY, normalizeCategoryName } from './categories'
import { MAIN_BILL_PLAN } from './recurring'
import type { Subscription, SubscriptionCycle } from './subscriptions'
import type { BudgetCategory, RecurringFrequency, RecurringItemTemplate } from '../types/budget'

// Items added while setting up the first paycheck: bills, subscriptions and other repeating spending.
// They are added one at a time and kept in the setup draft until the paycheck starts.

export type SetupItemType = 'bill' | 'subscription' | 'other'

export type SetupRecurringDraft = {
  id: string
  /** A bill, or other repeating spending such as groceries or gas (a planned expense). */
  kind: 'bill' | 'planned-expense'
  name: string
  amount: string
  category: BudgetCategory
  frequency: RecurringFrequency
  monthlyDueDay: string
  anchorDate: string
  /** Save up for this bill a little from every paycheck (LFT-060, same as in Repeating items). */
  setAsideEnabled: boolean
  setAsideAmount: string
  /** Power, water: the amount changes each time (same as in Repeating items). */
  amountVaries: boolean
}

export type SetupSubscriptionDraft = {
  id: string
  name: string
  amount: string
  cycle: SubscriptionCycle
  renewsOn: string
}

export type SetupItemsSummary = { count: number; total: number }

function pickCategory(categories: readonly BudgetCategory[], preferred: string) {
  return categories.includes(preferred) ? preferred : (categories[0] ?? FALLBACK_CATEGORY)
}

export function createEmptyRecurringDraft(kind: SetupRecurringDraft['kind'] = 'bill', categories: readonly BudgetCategory[] = []): SetupRecurringDraft {
  return {
    id: crypto.randomUUID(),
    kind,
    name: '',
    amount: '',
    category: categories.length ? pickCategory(categories, kind === 'bill' ? 'Housing' : 'Food') : kind === 'bill' ? 'Housing' : 'Food',
    frequency: kind === 'bill' ? 'monthly' : 'every-pay-period',
    monthlyDueDay: '1',
    anchorDate: localToday(),
    setAsideEnabled: false,
    setAsideAmount: '',
    amountVaries: false,
  }
}

export function createEmptySubscriptionDraft(): SetupSubscriptionDraft {
  return { id: crypto.randomUUID(), name: '', amount: '', cycle: 'monthly', renewsOn: localToday() }
}

export function normalizeSetupRecurringDraft(value: unknown, categories: readonly BudgetCategory[]): SetupRecurringDraft {
  const item = value as Partial<SetupRecurringDraft> | null
  const normalizedCategory = normalizeCategoryName(item?.category)
  return {
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(),
    kind: item?.kind === 'planned-expense' ? 'planned-expense' : 'bill',
    name: typeof item?.name === 'string' ? item.name : '',
    amount: typeof item?.amount === 'string' ? item.amount : '',
    category: normalizedCategory && categories.includes(normalizedCategory) ? normalizedCategory : (categories[0] ?? FALLBACK_CATEGORY),
    frequency:
      item?.frequency === 'monthly' ||
      item?.frequency === 'weekly' ||
      item?.frequency === 'biweekly' ||
      item?.frequency === 'every-pay-period' ||
      item?.frequency === 'one-time'
        ? item.frequency
        : 'monthly',
    monthlyDueDay: typeof item?.monthlyDueDay === 'string' ? item.monthlyDueDay : '1',
    anchorDate: typeof item?.anchorDate === 'string' ? item.anchorDate : '',
    setAsideEnabled: item?.setAsideEnabled === true,
    setAsideAmount: typeof item?.setAsideAmount === 'string' ? item.setAsideAmount : '',
    amountVaries: item?.amountVaries === true,
  }
}

export function normalizeSetupSubscriptionDraft(value: unknown): SetupSubscriptionDraft {
  const item = value as Partial<SetupSubscriptionDraft> | null
  return {
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(),
    name: typeof item?.name === 'string' ? item.name : '',
    amount: typeof item?.amount === 'string' ? item.amount : '',
    cycle: item?.cycle === 'weekly' || item?.cycle === 'yearly' ? item.cycle : 'monthly',
    renewsOn: typeof item?.renewsOn === 'string' && item.renewsOn ? item.renewsOn : localToday(),
  }
}

/** Nothing typed yet: a blank form can be left without saving anything. */
export function isBlankRecurringDraft(item: Pick<SetupRecurringDraft, 'name' | 'amount'>) {
  return !item.name.trim() && !item.amount.trim()
}

export function isBlankSubscriptionDraft(item: Pick<SetupSubscriptionDraft, 'name' | 'amount'>) {
  return !item.name.trim() && !item.amount.trim()
}

export function validateRecurringDraft(
  draft: SetupRecurringDraft,
): { kind: 'blank' } | { kind: 'partial'; error: string } | { kind: 'complete'; template: RecurringItemTemplate } {
  const noun = draft.kind === 'bill' ? 'bill' : 'item'
  if (isBlankRecurringDraft(draft)) return { kind: 'blank' }
  if (!draft.name.trim()) return { kind: 'partial', error: `Enter a ${noun} name.` }
  if (!draft.amount.trim()) return { kind: 'partial', error: `Enter a ${noun} amount.` }

  const amount = Number(draft.amount)
  if (!Number.isFinite(amount) || amount <= 0) return { kind: 'partial', error: `Enter a ${noun} amount greater than $0.` }
  if (!draft.category) return { kind: 'partial', error: 'Choose a category.' }
  if (draft.frequency === 'monthly') {
    const dueDay = Number(draft.monthlyDueDay)
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return { kind: 'partial', error: 'Enter a monthly due day from 1 to 31.' }
  } else if (!draft.anchorDate) {
    return { kind: 'partial', error: `Choose the first date this ${noun} happens.` }
  }
  const isBill = draft.kind === 'bill'
  const setAsideAmount = Number(draft.setAsideAmount)
  if (isBill && draft.setAsideEnabled && (!draft.setAsideAmount.trim() || !Number.isFinite(setAsideAmount) || setAsideAmount <= 0)) {
    return { kind: 'partial', error: 'Enter how much to set aside from each paycheck, or turn saving up off.' }
  }

  return {
    kind: 'complete',
    template: {
      id: crypto.randomUUID(),
      name: draft.name.trim(),
      amount: Math.round(amount * 100) / 100,
      category: draft.category,
      kind: draft.kind,
      planName: MAIN_BILL_PLAN,
      frequency: draft.frequency,
      dueDay: draft.frequency === 'monthly' ? Number(draft.monthlyDueDay) : undefined,
      anchorDate: draft.frequency === 'monthly' ? undefined : draft.anchorDate,
      ...(isBill && draft.setAsideEnabled ? { setAsideEnabled: true, setAsideAmount: Math.round(setAsideAmount * 100) / 100 } : {}),
      ...(isBill && draft.amountVaries ? { amountVaries: true } : {}),
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  }
}

export function validateSubscriptionDraft(
  item: SetupSubscriptionDraft,
): { kind: 'blank' } | { kind: 'partial'; error: string } | { kind: 'complete'; subscription: Subscription } {
  if (isBlankSubscriptionDraft(item)) return { kind: 'blank' }
  const name = item.name.trim()
  if (!name) return { kind: 'partial', error: 'Enter a subscription name.' }
  const amount = Number(item.amount.trim())
  if (!item.amount.trim() || !Number.isFinite(amount) || amount <= 0) return { kind: 'partial', error: 'Enter a subscription amount greater than $0.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.renewsOn)) return { kind: 'partial', error: 'Choose the next renewal date.' }
  return {
    kind: 'complete',
    subscription: {
      id: crypto.randomUUID(),
      name,
      amount: Math.round(amount * 100) / 100,
      cycle: item.cycle,
      renewsOn: item.renewsOn,
      active: true,
      createdAt: new Date().toISOString(),
    },
  }
}

/** How many items were added and what they add up to (each item's amount once, in whole cents). */
export function summarizeSetupItems(recurring: readonly SetupRecurringDraft[], subscriptions: readonly SetupSubscriptionDraft[]): SetupItemsSummary {
  const amounts = [...recurring, ...subscriptions].map((item) => Number(item.amount)).filter((value) => Number.isFinite(value) && value > 0)
  return {
    count: recurring.length + subscriptions.length,
    total: amounts.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100,
  }
}

const ORDINAL_SUFFIX = (day: number) => (day % 100 >= 11 && day % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th')

/** A short line under an item in the review list, like "Monthly, due the 15th". */
export function describeRecurringDraft(item: SetupRecurringDraft) {
  if (item.frequency === 'monthly') {
    const day = Number(item.monthlyDueDay)
    return Number.isInteger(day) && day >= 1 ? `Monthly, due the ${day}${ORDINAL_SUFFIX(day)}` : 'Monthly'
  }
  if (item.frequency === 'every-pay-period') return 'Every paycheck'
  if (item.frequency === 'one-time') return 'One time'
  return item.frequency === 'weekly' ? 'Weekly' : 'Every 2 weeks'
}
