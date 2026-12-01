import { describe, expect, it } from 'vitest'
import {
  buildImportPreview, detectColumns, findLastImportBatch, findMerchantRule, guessSpendingIsNegative, importRowsToExpenses,
  normalizeMerchantRules, renameRuleCategory, parseCsv, parseCsvAmount, parseCsvDate, suggestKeyword, upsertMerchantRule,
  type MerchantRule,
} from '../src/lib/csvImport'
import type { Bill, Expense } from '../src/types/budget'

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, doubled quotes, CRLF and BOM', () => {
    const parsed = parseCsv('﻿Date,Description,Amount\r\n11/02/2026,"Joe\'s ""Diner"", Inc",-12.50\r\n\r\n11/03/2026,Gas,-40\r\n')
    expect(parsed.headers).toEqual(['Date', 'Description', 'Amount'])
    expect(parsed.rows).toEqual([['11/02/2026', 'Joe\'s "Diner", Inc', '-12.50'], ['11/03/2026', 'Gas', '-40']])
  })
  it('detects semicolon and tab delimiters', () => {
    expect(parseCsv('Date;Description;Amount\n2026-11-02;Shop;5').rows[0]).toEqual(['2026-11-02', 'Shop', '5'])
    expect(parseCsv('Date\tDescription\tAmount\n2026-11-02\tShop\t5').rows[0]).toEqual(['2026-11-02', 'Shop', '5'])
  })
})

describe('detectColumns', () => {
  it('finds common bank headers', () => {
    expect(detectColumns(['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount'])).toEqual({ date: 0, description: 2, amount: 5, debit: null, credit: null })
    expect(detectColumns(['Date', 'Payee', 'Debit', 'Credit'])).toEqual({ date: 0, description: 1, amount: null, debit: 2, credit: 3 })
  })
  it('returns null when columns are missing', () => {
    expect(detectColumns(['Foo', 'Bar'])).toBeNull()
    expect(detectColumns(['Date', 'Description'])).toBeNull()
  })
})

describe('parseCsvDate / parseCsvAmount', () => {
  it('parses common date formats and rejects impossible dates', () => {
    expect(parseCsvDate('2026-11-02')).toBe('2026-11-02')
    expect(parseCsvDate('11/2/2026')).toBe('2026-11-02')
    expect(parseCsvDate('11/02/26')).toBe('2026-11-02')
    expect(parseCsvDate('02/30/2026')).toBeNull()
    expect(parseCsvDate('hello')).toBeNull()
  })
  it('parses money formats', () => {
    expect(parseCsvAmount('$1,234.50')).toBe(1234.5)
    expect(parseCsvAmount('(12.00)')).toBe(-12)
    expect(parseCsvAmount('-12.30')).toBe(-12.3)
    expect(parseCsvAmount('12.30-')).toBe(-12.3)
    expect(parseCsvAmount('abc')).toBeNull()
    expect(parseCsvAmount('')).toBeNull()
  })
})

describe('merchant rules', () => {
  const rules: MerchantRule[] = [
    { id: '1', keyword: 'amazon', category: 'Shopping' },
    { id: '2', keyword: 'amazon prime', category: 'Subscriptions' },
  ]
  it('prefers the longest matching keyword', () => {
    expect(findMerchantRule('AMAZON PRIME*1234', rules)?.category).toBe('Subscriptions')
    expect(findMerchantRule('Amazon.com order', rules)?.category).toBe('Shopping')
    expect(findMerchantRule('Target', rules)).toBeNull()
  })
  it('suggests a short keyword from messy descriptions', () => {
    expect(suggestKeyword('STARBUCKS #1234 NEW YORK NY')).toBe('starbucks')
    expect(suggestKeyword('SHELL 5521')).toBe('shell')
    expect(suggestKeyword('7 ELEVEN 221 TX')).toBe('eleven')
  })
  it('upserts and normalizes rules', () => {
    const next = upsertMerchantRule(rules, 'AMAZON', 'Other / Misc')
    expect(next).toHaveLength(2)
    expect(next.find((r) => r.id === '1')?.category).toBe('Other / Misc')
    expect(upsertMerchantRule(rules, 'Costco', 'Food')).toHaveLength(3)
    expect(normalizeMerchantRules([{ keyword: ' Shell ', category: 'Transport' }, { keyword: 'shell', category: 'x' }, null, { keyword: '', category: 'y' }])).toHaveLength(1)
    expect(normalizeMerchantRules('nope')).toEqual([])
  })
})

describe('buildImportPreview', () => {
  const csv = parseCsv(
    ['Date,Description,Amount', '11/05/2026,SHELL 5521,-40.00', '11/06/2026,PAYROLL,2000.00', '10/01/2026,OLD THING,-5.00', '11/07/2026,Coffee Shop,-4.25', 'bad,row,x'].join('\n'),
  )
  const columns = detectColumns(csv.headers)!
  const base = {
    parsed: csv, columns, spendingIsNegative: true, periodStart: '2026-11-01', periodEnd: '2026-11-14',
    rules: [{ id: 'r', keyword: 'shell', category: 'Transportation' }] as MerchantRule[],
    existingExpenses: [] as Expense[], availableCategories: ['Transportation', 'Other / Misc'],
  }
  it('keeps in-period spending, skips income, old rows and junk, applies rules', () => {
    const preview = buildImportPreview(base)
    expect(preview.rows.map((r) => r.name)).toEqual(['Coffee Shop', 'SHELL 5521'])
    expect(preview.rows[1]).toMatchObject({ amount: 40, category: 'Transportation', matchedRule: true })
    expect(preview.rows[0]).toMatchObject({ category: 'Other / Misc', matchedRule: false })
    expect(preview.skippedIncome).toBe(1)
    expect(preview.skippedOutsidePeriod).toBe(1)
    expect(preview.skippedUnreadable).toBe(1)
  })
  it('ignores a rule whose category no longer exists', () => {
    const preview = buildImportPreview({ ...base, availableCategories: ['Other / Misc'] })
    expect(preview.rows.find((r) => r.name.startsWith('SHELL'))?.category).toBe('Other / Misc')
  })
  it('flips sign when spending is positive', () => {
    const preview = buildImportPreview({ ...base, spendingIsNegative: false })
    expect(preview.rows.map((r) => r.name)).toEqual(['PAYROLL'])
    expect(preview.skippedIncome).toBe(3)
  })
  it('guesses the sign from the file', () => {
    expect(guessSpendingIsNegative(csv, columns)).toBe(true)
    const card = parseCsv('Date,Description,Amount\n11/05/2026,Shop,10\n11/06/2026,Shop,20\n11/07/2026,Refund,-5')
    expect(guessSpendingIsNegative(card, detectColumns(card.headers)!)).toBe(false)
  })
  it('flags rows already saved as duplicates', () => {
    const existing: Expense[] = [{ id: 'e', name: 'shell 5521', amount: 40, date: '2026-11-05', category: 'Transportation' }]
    const preview = buildImportPreview({ ...base, existingExpenses: existing })
    expect(preview.rows.find((r) => r.name.startsWith('SHELL'))?.duplicate).toBe(true)
    expect(preview.rows.find((r) => r.name === 'Coffee Shop')?.duplicate).toBe(false)
  })
  it('treats the same amount within a few days as already added, even with a different name', () => {
    const typedIn: Expense[] = [{ id: 'e', name: 'Gas', amount: 40, date: '2026-11-07', category: 'Transportation' }]
    const preview = buildImportPreview({ ...base, existingExpenses: typedIn })
    expect(preview.rows.find((r) => r.name.startsWith('SHELL'))?.duplicate).toBe(true)
    const farAway: Expense[] = [{ id: 'e', name: 'Gas', amount: 40, date: '2026-11-12', category: 'Transportation' }]
    expect(buildImportPreview({ ...base, existingExpenses: farAway }).rows.find((r) => r.name.startsWith('SHELL'))?.duplicate).toBe(false)
  })
  it('treats a bill you already added as already there, paid or not', () => {
    const bills: Bill[] = [{ id: 'b', name: 'Fuel card', amount: 40, dueDate: '2026-11-04', isPaid: true, paidDate: '2026-11-05', category: 'Transportation' } as Bill]
    const preview = buildImportPreview({ ...base, existingBills: bills })
    expect(preview.rows.find((r) => r.name.startsWith('SHELL'))?.duplicate).toBe(true)
    expect(preview.rows.find((r) => r.name === 'Coffee Shop')?.duplicate).toBe(false)
  })
  it('lets one saved expense cover only one bank row', () => {
    const coffees = parseCsv(['Date,Description,Amount', '11/03/2026,Cafe,-5.00', '11/04/2026,Cafe,-5.00', '11/05/2026,Cafe,-5.00'].join('\n'))
    const typedIn: Expense[] = [{ id: 'e', name: 'Coffee', amount: 5, date: '2026-11-04', category: 'Other / Misc' }]
    const preview = buildImportPreview({ ...base, parsed: coffees, columns: detectColumns(coffees.headers)!, existingExpenses: typedIn })
    expect(preview.rows.filter((r) => r.duplicate)).toHaveLength(1)
    expect(preview.rows.find((r) => r.duplicate)?.date).toBe('2026-11-04')
  })
  it('supports separate debit and credit columns', () => {
    const split = parseCsv('Date,Payee,Debit,Credit\n11/05/2026,Rent,500.00,\n11/06/2026,Refund,,20.00')
    const preview = buildImportPreview({ ...base, parsed: split, columns: detectColumns(split.headers)! })
    expect(preview.rows).toHaveLength(1)
    expect(preview.rows[0]).toMatchObject({ name: 'Rent', amount: 500 })
    expect(preview.skippedIncome).toBe(1)
  })
  it('turns rows into expenses with the chosen account', () => {
    const expenses = importRowsToExpenses(buildImportPreview(base).rows, 'acc-1', '2026-11-30T00:00:00.000Z')
    expect(expenses[0]).toMatchObject({ source: 'manual', accountId: 'acc-1', createdAt: '2026-11-30T00:00:00.000Z' })
    expect(importRowsToExpenses(buildImportPreview(base).rows, undefined)[0]).not.toHaveProperty('accountId')
  })
})

describe('backup', () => {
  it('adds merchantRules to a backup whenever they are supplied, even when empty', async () => {
    const { buildLeftlyBackup } = await import('../src/lib/storage')
    const params = { activeBudgetPeriod: null, bills: [], expenses: [], recurringTemplates: [], payPeriodHistory: [] }
    expect(buildLeftlyBackup(params)).not.toHaveProperty('merchantRules')
    expect(buildLeftlyBackup({ ...params, merchantRules: [] })).toHaveProperty('merchantRules', [])
    expect(buildLeftlyBackup({ ...params, subscriptions: [] })).toHaveProperty('subscriptions', [])
    expect(buildLeftlyBackup({ ...params, merchantRules: [{ id: '1', keyword: 'shell', category: 'Transportation' }] }).merchantRules).toHaveLength(1)
  })
})

describe('renameRuleCategory and big files', () => {
  it('moves rules to the new category name', () => {
    const rules: MerchantRule[] = [{ id: '1', keyword: 'shell', category: 'Gas' }, { id: '2', keyword: 'cafe', category: 'Food' }]
    expect(renameRuleCategory(rules, 'Gas', 'Fuel').map((r) => r.category)).toEqual(['Fuel', 'Food'])
    expect(renameRuleCategory(rules, 'Nope', 'X')).toBe(rules)
  })
  it('does not drop rows from long files', () => {
    const lines = ['Date,Description,Amount', ...Array.from({ length: 2500 }, (_, i) => `11/05/2026,Shop ${i},-1.00`)]
    expect(parseCsv(lines.join('\n')).rows).toHaveLength(2500)
  })
})

describe('import batches', () => {
  it('tags a whole import with one batch id', () => {
    const rows = [
      { key: '0', date: '2026-11-05', name: 'A', amount: 10, category: 'Other / Misc', matchedRule: false, duplicate: false },
      { key: '1', date: '2026-11-06', name: 'B', amount: 5.5, category: 'Other / Misc', matchedRule: false, duplicate: false },
    ]
    const expenses = importRowsToExpenses(rows, undefined, '2026-12-01T10:00:00.000Z', 'batch-1')
    expect(expenses.every((e) => e.importBatchId === 'batch-1')).toBe(true)
  })
  it('finds the most recent import to undo and ignores hand-entered spending', () => {
    const e = (id: string, amount: number, date: string, batch?: string, createdAt = '2026-12-01T10:00:00.000Z'): Expense => ({ id, name: id, amount, date, category: 'Other / Misc', createdAt, ...(batch ? { importBatchId: batch } : {}) })
    const all = [e('a', 10, '2026-11-05', 'old', '2026-11-20T10:00:00.000Z'), e('b', 20, '2026-11-06', 'new'), e('c', 5.25, '2026-11-09', 'new'), e('d', 99, '2026-11-07')]
    expect(findLastImportBatch(all)).toMatchObject({ batchId: 'new', count: 2, total: 25.25, firstDate: '2026-11-06', lastDate: '2026-11-09' })
    expect(findLastImportBatch([e('d', 99, '2026-11-07')])).toBeNull()
  })
})
