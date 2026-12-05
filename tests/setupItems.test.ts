import { describe, expect, it } from 'vitest'
import {
  createEmptyRecurringDraft,
  createEmptySubscriptionDraft,
  describeRecurringDraft,
  summarizeSetupItems,
  validateRecurringDraft,
  validateSubscriptionDraft,
} from '../src/lib/setupItems'

const categories = ['Housing', 'Utilities', 'Food', 'Other / Misc']

describe('setup items, one at a time', () => {
  it('starts a bill as monthly housing and other spending as every paycheck food', () => {
    const bill = createEmptyRecurringDraft('bill', categories)
    const other = createEmptyRecurringDraft('planned-expense', categories)
    expect([bill.kind, bill.frequency, bill.category]).toEqual(['bill', 'monthly', 'Housing'])
    expect([other.kind, other.frequency, other.category]).toEqual(['planned-expense', 'every-pay-period', 'Food'])
  })

  it('a bill becomes a Repeating items bill, with save up and changing amount kept', () => {
    const result = validateRecurringDraft({
      ...createEmptyRecurringDraft('bill', categories),
      name: ' Rent ',
      amount: '1050',
      monthlyDueDay: '15',
      setAsideEnabled: true,
      setAsideAmount: '525',
      amountVaries: true,
    })
    expect(result.kind).toBe('complete')
    if (result.kind !== 'complete') return
    expect(result.template).toMatchObject({ name: 'Rent', amount: 1050, kind: 'bill', frequency: 'monthly', dueDay: 15, setAsideAmount: 525, amountVaries: true })
  })

  it('other spending becomes planned spending, without bill-only options', () => {
    const result = validateRecurringDraft({ ...createEmptyRecurringDraft('planned-expense', categories), name: 'Groceries', amount: '200', setAsideEnabled: true })
    expect(result.kind).toBe('complete')
    if (result.kind !== 'complete') return
    expect(result.template.kind).toBe('planned-expense')
    expect(result.template.frequency).toBe('every-pay-period')
    expect(result.template.setAsideEnabled).toBeUndefined()
  })

  it('says what is missing, and a blank form is just blank', () => {
    const bill = createEmptyRecurringDraft('bill', categories)
    expect(validateRecurringDraft(bill).kind).toBe('blank')
    expect(validateRecurringDraft({ ...bill, name: 'Phone' })).toEqual({ kind: 'partial', error: 'Enter a bill amount.' })
    expect(validateRecurringDraft({ ...bill, name: 'Phone', amount: '80', monthlyDueDay: '40' })).toEqual({
      kind: 'partial',
      error: 'Enter a monthly due day from 1 to 31.',
    })
    const sub = createEmptySubscriptionDraft()
    expect(validateSubscriptionDraft(sub).kind).toBe('blank')
    expect(validateSubscriptionDraft({ ...sub, name: 'Netflix' })).toEqual({ kind: 'partial', error: 'Enter a subscription amount greater than $0.' })
    expect(validateSubscriptionDraft({ ...sub, name: 'Netflix', amount: '15.49' }).kind).toBe('complete')
  })

  it('counts the items and adds their amounts in whole cents', () => {
    const bills = [0.1, 0.2, 1050].map((amount) => ({ ...createEmptyRecurringDraft('bill', categories), name: 'x', amount: String(amount) }))
    const subs = [{ ...createEmptySubscriptionDraft(), name: 'Netflix', amount: '15.49' }]
    expect(summarizeSetupItems(bills, subs)).toEqual({ count: 4, total: 1065.79 })
    expect(summarizeSetupItems([], [])).toEqual({ count: 0, total: 0 })
  })

  it('describes each item in a short line for the review list', () => {
    const bill = createEmptyRecurringDraft('bill', categories)
    expect(describeRecurringDraft({ ...bill, monthlyDueDay: '1' })).toBe('Monthly, due the 1st')
    expect(describeRecurringDraft({ ...bill, monthlyDueDay: '12' })).toBe('Monthly, due the 12th')
    expect(describeRecurringDraft({ ...bill, monthlyDueDay: '22' })).toBe('Monthly, due the 22nd')
    expect(describeRecurringDraft({ ...bill, frequency: 'every-pay-period' })).toBe('Every paycheck')
  })
})
