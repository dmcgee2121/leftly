import { describe, expect, it } from 'vitest'
import { buildMoneyOutLines, sheetLineDateLabel } from '../src/lib/moneyOut'
import type { Bill } from '../src/types/budget'

const format = (value: string) => `<${value}>`
const bill = (extra: Partial<Bill>): Bill => ({ id: 'b', name: 'Phone', amount: 50, dueDate: '2026-12-10', isPaid: false, category: 'Other / Misc', ...extra })
const label = (b: Bill) => sheetLineDateLabel(buildMoneyOutLines([b], [], [])[0], format)

describe('paycheck sheet date line', () => {
  it('an unpaid bill shows its due date', () => expect(label(bill({}))).toBe('Due <2026-12-10>'))
  it('a bill due Dec 10 and paid Dec 4 shows the paid date', () => expect(label(bill({ isPaid: true, paidDate: '2026-12-04' }))).toBe('Paid <2026-12-04>'))
  it('a paid bill with no paid date just says Paid', () => expect(label(bill({ isPaid: true }))).toBe('Paid'))
})
