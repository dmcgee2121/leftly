import { describe, expect, it } from 'vitest'
import { generateRecurringItems } from '../src/lib/recurring'
import { estimateBillAmount, learnBillAmount, needsRealAmount } from '../src/lib/variableBills'
import { buildLeftlyBackup, loadRecurringTemplates, parseLeftlyBackupJson, restoreLeftlyBackup } from '../src/lib/storage'
import type { BudgetPeriod } from '../src/types/budget'
import { template } from './fixtures'

const period: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-04', endDate: '2026-12-18', income: 2000 }
const power = template({ id: 'power', name: 'Power', amount: 120, category: 'Utilities', frequency: 'monthly', scheduleType: 'monthly', dueDay: 12, amountVaries: true })

describe('bills whose amount changes', () => {
  it('uses the usual amount until a real amount comes in, and marks the bill as an estimate', () => {
    const generated = generateRecurringItems({ templates: [power], period })
    expect(generated.bills.map((bill) => [bill.amount, bill.isEstimate])).toEqual([[120, true]])
    expect(needsRealAmount(generated.bills[0])).toBe(true)
  })

  it('learns from real amounts: the estimate is the average of the last 3', () => {
    let item = power
    for (const amount of [98.4, 131.1, 142.25, 110]) item = learnBillAmount(item, amount)
    expect(item.recentAmounts).toEqual([131.1, 142.25, 110])
    expect(estimateBillAmount(item)).toBe(127.78)
    expect(generateRecurringItems({ templates: [item], period }).bills[0].amount).toBe(127.78)
  })

  it('leaves fixed bills exactly as they were', () => {
    const rent = template({ id: 'rent', amount: 1200, dueDay: 5 })
    expect(learnBillAmount(rent, 999)).toBe(rent)
    expect(estimateBillAmount(rent)).toBe(1200)
    const bill = generateRecurringItems({ templates: [rent], period }).bills[0]
    expect(bill.isEstimate).toBeUndefined()
    expect(needsRealAmount(bill)).toBe(false)
  })

  it('a paid estimate no longer asks for its amount', () => {
    expect(needsRealAmount({ isEstimate: true, isPaid: true })).toBe(false)
  })

  it('keeps the setting and learned amounts through a backup', () => {
    const values = new Map<string, string>()
    const localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) }
    Object.assign(globalThis, { window: { localStorage } })
    const messy = { ...power, recentAmounts: [100, 'x', -5, 110, 120, 130] } as unknown as typeof power
    const backup = buildLeftlyBackup({ activeBudgetPeriod: period, bills: [], expenses: [], recurringTemplates: [messy], payPeriodHistory: [] })
    const parsed = parseLeftlyBackupJson(JSON.stringify(backup))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    restoreLeftlyBackup(parsed.backup)
    const [saved] = loadRecurringTemplates()
    expect(saved.amountVaries).toBe(true)
    expect(saved.recentAmounts).toEqual([110, 120, 130])
  })
})
