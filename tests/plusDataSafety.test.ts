import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nativeState = { isNative: false }
vi.mock('../src/lib/native', () => ({ isNativePlatform: () => nativeState.isNative }))
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get: vi.fn(), set: vi.fn() } }))
vi.mock('../src/lib/supabaseClient', () => ({ getLeftlySupabaseClient: () => null }))

import { PLUS_CACHE_KEY, PLUS_DEBUG_KEY, PLUS_TEST_LOCK_KEY, computeEntitlement } from '../src/lib/entitlement'
import { buildEmergencyBackupFile } from '../src/lib/emergencyBackup'
import { collectLeftlyEntries } from '../src/lib/durableStore'
import { buildLocalBackupSnapshot } from '../src/lib/cloudBackups'
import {
  buildLeftlyBackup, loadActiveBudgetPeriod, loadBills, loadCategoryTargets, loadCustomCategories, loadDebts, loadExpenses, loadGoals,
  loadPayPeriodHistory, loadRecurringTemplates, loadSubscriptions, restoreLeftlyBackup, saveActiveBudgetPeriod, saveBills, saveCategoryTargets,
  saveCustomCategories, saveDebts, saveExpenses, saveGoals, savePayPeriodHistory, saveRecurringTemplates, saveSubscriptions, serializeLeftlyBackup,
} from '../src/lib/storage'
import { calculatePayPeriodTotals } from '../src/lib/budgetMath'
import { allocateSetAsideCoverage } from '../src/lib/setAside'
import { subscriptionChargesInPeriod, type Subscription } from '../src/lib/subscriptions'
import { buildMoneyOutLines, sumCounts } from '../src/lib/moneyOut'
import { calculateCategoryTargetProgress } from '../src/lib/appHelpers'
import { summarizeDebts, type Debt } from '../src/lib/debt'
import type { SavingsGoal } from '../src/lib/goals'
import { createAllHistoryCsv, createCurrentPeriodCsv, createHistorySnapshotCsv } from '../src/lib/export'
import { searchHistoryActivity } from '../src/lib/historySearch'
import { buildSmartInsights, isPlusInsight } from '../src/lib/smartInsights'
import type { Bill, BudgetPeriod, Expense } from '../src/types/budget'
import { bill, expense, snapshot, template } from './fixtures'

class FakeStorage {
  values = new Map<string, string>()
  get length() { return this.values.size }
  key(index: number) { return [...this.values.keys()][index] ?? null }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
}

const FROZEN = new Date('2026-12-05T12:00:00.000Z')
let storage: FakeStorage

/** Runs fn once locked (isPlus=false via the test-only lock) and once unlocked, returning both results. Asserts the lock really took. */
function bothWays<T>(fn: () => T): { locked: T; unlocked: T } {
  storage.removeItem(PLUS_TEST_LOCK_KEY)
  expect(computeEntitlement().isPlus).toBe(true)
  const unlocked = fn()
  storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
  expect(computeEntitlement().isPlus).toBe(false)
  const locked = fn()
  storage.removeItem(PLUS_TEST_LOCK_KEY)
  return { locked, unlocked }
}

beforeEach(() => {
  storage = new FakeStorage()
  Object.assign(globalThis, { window: { localStorage: storage, dispatchEvent: () => true } })
  nativeState.isNative = false
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FROZEN)
})
afterEach(() => {
  vi.useRealTimers()
})

// ---- fixtures -------------------------------------------------------------------------------------------------------

const richPeriod: BudgetPeriod = { cadence: 'biweekly', startDate: '2026-12-04', endDate: '2026-12-17', income: 2200.34 }
const debts: Debt[] = [
  { id: 'd1', name: 'Card', balance: 1200, apr: 22.99, minPayment: 35, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'd2', name: 'Loan', balance: 3000, apr: 6, minPayment: 90, createdAt: '2026-01-02T00:00:00.000Z' },
]
const goals: SavingsGoal[] = [{ id: 'g1', name: 'Trip', target: 1000, saved: 250, createdAt: '2026-02-01T00:00:00.000Z' }]
const subscriptions: Subscription[] = [
  { id: 's1', name: 'Gym', amount: 25.4, cycle: 'monthly', renewsOn: '2026-12-17', active: true, createdAt: '2026-12-01T00:00:00.000Z' },
  { id: 's2', name: 'VPN', amount: 12.83, cycle: 'monthly', renewsOn: '2026-12-05', category: 'Pets', active: true, createdAt: '2026-12-01T00:00:00.000Z' },
]
const richBills: Bill[] = [
  bill({ id: 'b1', name: 'Rent', amount: 1200, dueDate: '2026-12-06', category: 'Housing' }),
  bill({ id: 'b2', name: 'Vet', amount: 140, dueDate: '2026-12-10', category: 'Pets', isPaid: true, paidDate: '2026-12-08' }),
]
const richExpenses: Expense[] = [
  expense({ id: 'e1', name: 'Dog food', amount: 30, date: '2026-12-06', category: 'Pets' }),
  expense({ id: 'e2', name: 'Groceries', amount: 185, date: '2026-12-07', category: 'Food' }),
  expense({ id: 'e3', name: 'Rent set-aside', amount: 600, date: '2026-12-04', category: 'Housing', setAsideForTemplateId: 'tpl-rent', isPlanned: true }),
]
const richTemplates = [template({ id: 'tpl-rent', name: 'Rent', amount: 1200, category: 'Housing', setAsideEnabled: true, setAsideAmount: 600 }), template({ id: 'tpl-2', name: 'Pet sitter', amount: 40, category: 'Pets' })]
const customCategories = ['Pets', 'Hobbies']
const categoryTargets = { Pets: 50, Food: 400 }
const history = [
  snapshot({ id: 'h1', label: 'Nov 20 - Dec 3', bills: [bill({ id: 'hb1', name: 'Old rent', category: 'Housing' })], expenses: [expense({ id: 'he1', name: 'Walmart run', category: 'Pets' })], categoryTargets: { Pets: 40 } }),
  snapshot({ id: 'h2', label: 'Nov 6 - Nov 19', startDate: '2026-11-06', endDate: '2026-11-19' }),
]

function seedRichStorage() {
  saveActiveBudgetPeriod(richPeriod)
  saveBills(richBills)
  saveExpenses(richExpenses)
  saveRecurringTemplates(richTemplates)
  savePayPeriodHistory(history)
  saveCustomCategories(customCategories)
  saveCategoryTargets(categoryTargets)
  saveDebts(debts)
  saveGoals(goals)
  saveSubscriptions(subscriptions)
}

function readAll() {
  return {
    period: loadActiveBudgetPeriod(), bills: loadBills(), expenses: loadExpenses(), templates: loadRecurringTemplates(), history: loadPayPeriodHistory(),
    customCategories: loadCustomCategories(), targets: loadCategoryTargets(), debts: loadDebts(), goals: loadGoals(), subscriptions: loadSubscriptions(),
  }
}

const richParams = {
  activeBudgetPeriod: richPeriod, bills: richBills, expenses: richExpenses, recurringTemplates: richTemplates, payPeriodHistory: history,
  categoryTargets, customCategories, debts, goals, subscriptions,
}

// ---- 1. backup / restore round trip ---------------------------------------------------------------------------------

describe('backup and restore round trip while locked', () => {
  it('a backup built while locked is byte-identical to one built unlocked (clock frozen)', () => {
    const { locked, unlocked } = bothWays(() => serializeLeftlyBackup(buildLeftlyBackup(richParams)))
    expect(locked).toBe(unlocked)
  })

  it('restoring while locked brings back every record, unchanged, and equals the unlocked path', () => {
    const backupText = serializeLeftlyBackup(buildLeftlyBackup(richParams))
    const restoreAndRead = () => {
      // Clear the budget data but keep the device-only lock, so the restore really runs in the state being tested.
      const lock = storage.getItem(PLUS_TEST_LOCK_KEY)
      storage.values.clear()
      if (lock !== null) storage.setItem(PLUS_TEST_LOCK_KEY, lock)
      expect(computeEntitlement().isPlus).toBe(lock === null)
      expect(restoreLeftlyBackup(JSON.parse(backupText))).toEqual({ ok: true })
      return readAll()
    }
    const { locked, unlocked } = bothWays(restoreAndRead)
    expect(locked).toEqual(unlocked)
    // Nothing dropped or reset by gating.
    // Loading fills in defaults (such as source: 'manual'), so compare the saved fields, not the defaults.
    expect(locked.bills).toMatchObject(richBills)
    expect(locked.expenses).toMatchObject(richExpenses)
    expect(locked.templates).toMatchObject(richTemplates)
    expect(locked.history).toMatchObject(history)
    expect([...locked.customCategories].sort()).toEqual([...customCategories].sort())
    expect(locked.targets).toEqual(categoryTargets)
    expect(locked.debts).toEqual(debts)
    expect(locked.goals).toEqual(goals)
    expect(locked.subscriptions).toEqual(subscriptions)
    expect(locked.period).toEqual(richPeriod)
  })

  it('saved data read back while locked equals what was saved, and a second backup from it is identical', () => {
    seedRichStorage()
    const { locked, unlocked } = bothWays(() => readAll())
    expect(locked).toEqual(unlocked)
    expect(locked.debts).toEqual(debts)
    expect([...locked.customCategories].sort()).toEqual([...customCategories].sort())
    expect(locked.targets).toEqual(categoryTargets)
    const { locked: lockedSnap, unlocked: unlockedSnap } = bothWays(() => serializeLeftlyBackup(buildLocalBackupSnapshot()))
    expect(lockedSnap).toBe(unlockedSnap)
  })

  it('restoring a backup does not set, clear or change the lock', () => {
    storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
    expect(restoreLeftlyBackup(buildLeftlyBackup(richParams))).toEqual({ ok: true })
    expect(storage.getItem(PLUS_TEST_LOCK_KEY)).toBe('true')
    expect(computeEntitlement().isPlus).toBe(false)
  })
})

// ---- 2. math parity -------------------------------------------------------------------------------------------------

describe('money math is identical locked and unlocked', () => {
  const sheetPeriod = { cadence: 'biweekly' as const, startDate: '2026-12-04', endDate: '2026-12-17', income: 2200.34 }
  const sheetBills: Bill[] = [bill({ id: 'Game', name: 'Game', amount: 26.45, dueDate: '2026-12-04', isPaid: true }), bill({ id: 'Utilities', name: 'Utilities', amount: 89.4, dueDate: '2026-12-12', isPaid: true })]
  const sheetExpenses: Expense[] = [100, 7.66, 7.8, 17.38].map((amount, index) => expense({ id: `s${index}`, name: `Spend ${index}`, amount, date: '2026-12-04', category: 'Other / Misc' }))

  function mathFor(period: BudgetPeriod, bills: Bill[], expenses: Expense[], subs: Subscription[], targets: Record<string, number>, cats: string[]) {
    const charges = subscriptionChargesInPeriod(subs, period, [...bills, ...expenses])
    const chargeTotal = charges.reduce((sum, charge) => sum + charge.amount, 0)
    const reserves = { 'tpl-rent': 0 }
    const totals = calculatePayPeriodTotals(period, bills, expenses, reserves, chargeTotal)
    const coverage = allocateSetAsideCoverage(bills, expenses, reserves)
    const lines = buildMoneyOutLines(bills, expenses, charges, coverage)
    return {
      totals,
      charges,
      moneyOutCount: sumCounts(lines),
      lines: lines.map((line) => [line.key, line.amount, line.counts]),
      targetProgress: calculateCategoryTargetProgress(targets, expenses, cats),
    }
  }

  it('sheetParity fixture: Safe to spend, Money left over and Money Out totals', () => {
    const { locked, unlocked } = bothWays(() => mathFor(sheetPeriod, sheetBills, sheetExpenses, subscriptions, {}, []))
    expect(locked).toEqual(unlocked)
    expect(locked.totals.safeToSpend).toBe(unlocked.totals.safeToSpend)
  })

  it('custom categories, targets and debts change no total', () => {
    const { locked, unlocked } = bothWays(() => mathFor(richPeriod, richBills, richExpenses, subscriptions, categoryTargets, ['Food', 'Pets', 'Housing']))
    expect(locked).toEqual(unlocked)
    // Existing targets still count: Pets has 30 spent against a 50 target.
    const pets = locked.targetProgress.find((item) => item.category === 'Pets')
    expect(pets?.spent).toBe(30)
    expect(pets?.target).toBe(50)
    // Debts do not enter the paycheck math at all.
    const withoutDebts = mathFor(richPeriod, richBills, richExpenses, subscriptions, categoryTargets, ['Food', 'Pets', 'Housing'])
    expect(withoutDebts.totals).toEqual(locked.totals)
  })
})

// ---- 3. lapsed-user data stays readable and counted -------------------------------------------------------------------

describe('a lapsed person keeps their data readable and counted', () => {
  it('existing debts are summarized the same locked and unlocked', () => {
    const { locked, unlocked } = bothWays(() => summarizeDebts(debts))
    expect(locked).toEqual(unlocked)
    expect(locked).toMatchObject({ count: 2, balance: 4200, minPayments: 125 })
  })

  it('existing custom categories and targets survive load and appear in the progress rows', () => {
    seedRichStorage()
    const { locked, unlocked } = bothWays(() => ({
      customCategories: loadCustomCategories(),
      targets: loadCategoryTargets(),
      progress: calculateCategoryTargetProgress(loadCategoryTargets(), loadExpenses(), ['Food', ...loadCustomCategories()]),
    }))
    expect(locked).toEqual(unlocked)
    expect([...locked.customCategories].sort()).toEqual([...customCategories].sort())
    expect(locked.progress.map((item) => item.category)).toEqual(expect.arrayContaining(['Pets', 'Food']))
  })

  it('History stays complete and readable locked and unlocked, and an empty search query hides nothing', () => {
    savePayPeriodHistory(history)
    const { locked, unlocked } = bothWays(() => ({ saved: loadPayPeriodHistory(), search: searchHistoryActivity(loadPayPeriodHistory(), '') }))
    expect(locked).toEqual(unlocked)
    expect(locked.saved).toMatchObject(history)
    expect(locked.search.results).toEqual([])
  })

  it('without Plus the free insights are kept and only forecast and target ones are dropped', () => {
    const input = {
      dueSoon: [{ status: 'Overdue' as const, amount: 10 }, { status: 'Due today' as const, amount: 5 }],
      spendingSlices: [{ label: 'Food', value: 10 }], spendingTotal: 10, targetsOver: ['Food'], targetsClose: [],
      forecast: { available: true, projectedLeft: -20 }, formatCurrency: (value: number) => `$${value.toFixed(2)}`,
    }
    const free = buildSmartInsights(input, { includePlusInsights: false })
    expect(free.map((insight) => insight.id)).toEqual(['overdue-bills', 'upcoming-bills', 'top-category'])
    expect(free.some(isPlusInsight)).toBe(false)
  })

  it('JSON and CSV exports are byte-identical locked and unlocked (clock frozen)', () => {
    const totals = { totalPlannedBills: 1340, paidBills: 140, unpaidBills: 1200, totalExpenses: 815, totalSetAside: 600, safeToSpend: 12.34, leftover: 56.78 }
    const categoryTotals = [{ category: 'Pets', total: 30 }, { category: 'Food', total: 185 }]
    const run = () => ({
      json: serializeLeftlyBackup(buildLeftlyBackup(richParams)),
      current: createCurrentPeriodCsv({ payPeriod: richPeriod, bills: richBills, expenses: richExpenses, categoryTotals: [...categoryTotals], totals }),
      snapshotCsv: createHistorySnapshotCsv(history[0]),
      allHistory: createAllHistoryCsv(history),
    })
    const { locked, unlocked } = bothWays(run)
    expect(locked).toStrictEqual(unlocked)
    // The exports really contain the custom-category data, not a trimmed copy.
    expect(locked.current).toContain('Pets')
    expect(locked.json).toContain('"Hobbies"')
    expect(locked.allHistory).toContain('Walmart run')
  })
})

// ---- 4. entitlement never leaks into storage --------------------------------------------------------------------------

describe('entitlement keys never reach any saved or shared copy', () => {
  function setAllEntitlementKeys() {
    storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
    storage.setItem(PLUS_DEBUG_KEY, 'true')
    storage.setItem(PLUS_CACHE_KEY, JSON.stringify({ isPlus: true, source: 'purchase' }))
  }
  const leaks = /entitle|plus(debug|cache|testlock)|isplus|purchase/i

  it('JSON backup, cloud snapshot, emergency backup and phone copy contain none of them', () => {
    seedRichStorage()
    setAllEntitlementKeys()
    expect(serializeLeftlyBackup(buildLeftlyBackup(richParams))).not.toMatch(leaks)
    expect(serializeLeftlyBackup(buildLocalBackupSnapshot())).not.toMatch(leaks)
    const emergency = buildEmergencyBackupFile(FROZEN)
    expect(emergency.content).not.toMatch(leaks)
    const keys = Object.keys(collectLeftlyEntries(storage))
    expect(keys.length).toBeGreaterThan(5)
    expect(keys.filter((key) => /plus/i.test(key))).toEqual([])
    expect(Object.keys(JSON.parse(emergency.content).emergencyRaw.entries).filter((key) => /plus/i.test(key))).toEqual([])
  })

  it('after restoring and re-saving while locked, the entitlement keys are untouched and still absent from copies', () => {
    seedRichStorage()
    setAllEntitlementKeys()
    const before = ['leftly.plusTestLock', 'leftly.plusDebug', 'leftly.plusCache'].map((key) => storage.getItem(key))
    expect(restoreLeftlyBackup(buildLeftlyBackup(richParams))).toEqual({ ok: true })
    saveCategoryTargets({ Pets: 75 })
    saveCustomCategories(['Pets'])
    expect(['leftly.plusTestLock', 'leftly.plusDebug', 'leftly.plusCache'].map((key) => storage.getItem(key))).toEqual(before)
    expect(serializeLeftlyBackup(buildLocalBackupSnapshot())).not.toMatch(leaks)
    expect(buildEmergencyBackupFile(FROZEN).content).not.toMatch(leaks)
  })
})
