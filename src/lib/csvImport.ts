// Bank CSV import (LFT-028). Everything runs on this device: the file is read in the browser,
// previewed, and only saved as ordinary expenses when the person taps Import.

import { FALLBACK_CATEGORY } from './categories'
import type { Bill, BudgetCategory, Expense } from '../types/budget'

export type MerchantRule = { id: string; keyword: string; category: BudgetCategory }

export type ParsedCsv = { headers: string[]; rows: string[][] }

export type ColumnMap = { date: number; description: number; amount: number | null; debit: number | null; credit: number | null }

export type ImportRow = {
  key: string
  date: string
  name: string
  amount: number
  category: BudgetCategory
  /** True when this category came from a saved rule rather than the fallback. */
  matchedRule: boolean
  duplicate: boolean
}

export type ImportPreview = {
  rows: ImportRow[]
  skippedIncome: number
  skippedOutsidePeriod: number
  skippedUnreadable: number
}

function sniffDelimiter(firstLine: string) {
  const counts = [',', ';', '\t'].map((delimiter) => ({ delimiter, count: firstLine.split(delimiter).length - 1 }))
  counts.sort((a, b) => b.count - a.count)
  return counts[0].count > 0 ? counts[0].delimiter : ','
}

/** Small RFC 4180 style parser: quoted fields, doubled quotes, CRLF, BOM. */
export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, '')
  const delimiter = sniffDelimiter(text.split(/\r?\n/, 1)[0] ?? '')
  const table: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(field)
      field = ''
      if (row.some((cell) => cell.trim() !== '')) table.push(row)
      row = []
    } else {
      field += char
    }
  }
  row.push(field)
  if (row.some((cell) => cell.trim() !== '')) table.push(row)

  const [headers = [], ...rows] = table
  return { headers: headers.map((header) => header.trim()), rows }
}

const DATE_NAMES = ['transaction date', 'trans date', 'posting date', 'post date', 'posted date', 'date posted', 'date']
const DESCRIPTION_NAMES = ['description', 'merchant', 'payee', 'name', 'memo', 'details', 'transaction']
const AMOUNT_NAMES = ['amount', 'transaction amount', 'amt']
const DEBIT_NAMES = ['debit', 'debits', 'withdrawal', 'withdrawals', 'money out', 'paid out']
const CREDIT_NAMES = ['credit', 'credits', 'deposit', 'deposits', 'money in', 'paid in']

function findColumn(headers: string[], names: string[]) {
  const lowered = headers.map((header) => header.trim().toLowerCase())
  for (const name of names) {
    const exact = lowered.indexOf(name)
    if (exact !== -1) return exact
  }
  for (const name of names) {
    const partial = lowered.findIndex((header) => header.includes(name))
    if (partial !== -1) return partial
  }
  return -1
}

export function detectColumns(headers: string[]): ColumnMap | null {
  const date = findColumn(headers, DATE_NAMES)
  const description = findColumn(headers, DESCRIPTION_NAMES)
  const amount = findColumn(headers, AMOUNT_NAMES)
  const debit = findColumn(headers, DEBIT_NAMES)
  const credit = findColumn(headers, CREDIT_NAMES)
  if (date === -1 || description === -1) return null
  if (amount === -1 && debit === -1 && credit === -1) return null
  return {
    date,
    description,
    amount: amount === -1 ? null : amount,
    debit: debit === -1 ? null : debit,
    credit: credit === -1 ? null : credit,
  }
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function isRealDate(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/** Accepts 2026-11-30, 11/30/2026, 11/30/26 and 11-30-2026. Returns YYYY-MM-DD or null. */
export function parseCsvDate(value: string): string | null {
  const text = value.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(text)
  if (iso) {
    const [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    return isRealDate(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null
  }
  const us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(text)
  if (us) {
    const [month, day] = [Number(us[1]), Number(us[2])]
    const year = us[3].length === 2 ? 2000 + Number(us[3]) : Number(us[3])
    return isRealDate(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null
  }
  return null
}

/** "$1,234.50", "(12.00)", "-12.00", "12.00-" → number. Returns null if unreadable. */
export function parseCsvAmount(value: string): number | null {
  let text = value.trim()
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (text.endsWith('-')) {
    negative = true
    text = text.slice(0, -1)
  }
  text = text.replace(/[$,\s]/g, '')
  if (text.startsWith('-')) {
    negative = !negative
    text = text.slice(1)
  } else if (text.startsWith('+')) {
    text = text.slice(1)
  }
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(text)) return null
  const amount = Math.round(Number(text) * 100) / 100
  return negative ? -amount : amount
}

/** Bank exports disagree on sign. Checking usually shows spending as negative, many card exports as positive. */
export function guessSpendingIsNegative(parsed: ParsedCsv, columns: ColumnMap): boolean {
  if (columns.amount === null) return true
  let negative = 0
  let positive = 0
  for (const row of parsed.rows) {
    const amount = parseCsvAmount(row[columns.amount] ?? '')
    if (amount === null || amount === 0) continue
    if (amount < 0) negative += 1
    else positive += 1
  }
  return negative >= positive
}

export function normalizeMerchant(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** A short, stable keyword from a messy bank description, e.g. "STARBUCKS #1234 NYC" → "starbucks". */
export function suggestKeyword(name: string) {
  const words = normalizeMerchant(name)
    .split(' ')
    .filter((word) => word.length >= 2 && !/^\d+$/.test(word))
  // The first word is usually the merchant; keep two only when it is very short ("7 eleven" style names).
  return (words[0] && words[0].length >= 4 ? words.slice(0, 1) : words.slice(0, 2)).join(' ')
}

/** Match text ignores pure-number words (store numbers, references) so keywords stay simple. */
export function matchText(name: string) {
  return normalizeMerchant(name).split(' ').filter((word) => !/^\d+$/.test(word)).join(' ')
}

export function findMerchantRule(name: string, rules: MerchantRule[]): MerchantRule | null {
  const haystack = matchText(name)
  // Longest keyword wins, so "amazon prime" beats "amazon".
  const sorted = [...rules].sort((a, b) => b.keyword.length - a.keyword.length)
  return sorted.find((rule) => rule.keyword && haystack.includes(rule.keyword)) ?? null
}

export function normalizeMerchantRules(value: unknown): MerchantRule[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const rules: MerchantRule[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const keyword = typeof raw.keyword === 'string' ? normalizeMerchant(raw.keyword) : ''
    const category = typeof raw.category === 'string' ? raw.category.trim() : ''
    if (!keyword || !category || seen.has(keyword)) continue
    seen.add(keyword)
    rules.push({ id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(), keyword, category })
  }
  return rules
}

/** Add or update the rule for a keyword. */
export function upsertMerchantRule(rules: MerchantRule[], keyword: string, category: BudgetCategory): MerchantRule[] {
  const normalized = normalizeMerchant(keyword)
  if (!normalized) return rules
  const existing = rules.find((rule) => rule.keyword === normalized)
  if (existing) return rules.map((rule) => (rule.id === existing.id ? { ...rule, category } : rule))
  return [...rules, { id: crypto.randomUUID(), keyword: normalized, category }]
}

const DUPLICATE_WINDOW_DAYS = 3

function daysApart(a: string, b: string) {
  const first = Date.parse(`${a}T00:00:00Z`)
  const second = Date.parse(`${b}T00:00:00Z`)
  if (!Number.isFinite(first) || !Number.isFinite(second)) return Number.POSITIVE_INFINITY
  return Math.abs(first - second) / 86_400_000
}

/**
 * Marks rows that are probably already in Leftly. A bank names things differently than you do
 * ("NAVY FED PYMT" vs "Car payment"), so the same amount within a few days counts, for both
 * spending you typed in and bills you added (a paid bill shows up in the bank file as spending).
 * Each saved expense or bill covers at most one bank row: exact matches go first, then the
 * closest date, so three $5 coffees are not all hidden by one $5 coffee you already entered.
 */
function markDuplicates(rows: ImportRow[], existing: Expense[], bills: Bill[]) {
  type Candidate = { cents: number; dates: string[]; name: string | null; used: boolean }
  const pool: Candidate[] = [
    ...existing.map((expense) => ({ cents: Math.round(expense.amount * 100), dates: [expense.date], name: normalizeMerchant(expense.name), used: false })),
    ...bills.map((bill) => ({
      cents: Math.round(bill.amount * 100),
      dates: [bill.dueDate, bill.paidDate].filter((date): date is string => Boolean(date)),
      name: null,
      used: false,
    })),
  ]
  const closest = (candidate: Candidate, date: string) => Math.min(...candidate.dates.map((value) => daysApart(value, date)))
  const duplicates = new Set<string>()

  // Pass 1: same date, amount and name as something you entered.
  for (const row of rows) {
    const cents = Math.round(row.amount * 100)
    const name = normalizeMerchant(row.name)
    const match = pool.find((candidate) => !candidate.used && candidate.name === name && candidate.cents === cents && candidate.dates.includes(row.date))
    if (match) {
      match.used = true
      duplicates.add(row.key)
    }
  }
  // Pass 2: same amount within a few days. The closest pairs are matched first, so each saved
  // item ends up beside the bank row that is nearest to it.
  const pairs: Array<{ row: ImportRow; candidate: Candidate; gap: number }> = []
  for (const row of rows) {
    if (duplicates.has(row.key)) continue
    const cents = Math.round(row.amount * 100)
    for (const candidate of pool) {
      if (candidate.used || candidate.cents !== cents) continue
      const gap = closest(candidate, row.date)
      if (gap <= DUPLICATE_WINDOW_DAYS) pairs.push({ row, candidate, gap })
    }
  }
  pairs.sort((a, b) => a.gap - b.gap)
  for (const { row, candidate } of pairs) {
    if (candidate.used || duplicates.has(row.key)) continue
    candidate.used = true
    duplicates.add(row.key)
  }
  return duplicates
}

export function buildImportPreview(params: {
  parsed: ParsedCsv
  columns: ColumnMap
  spendingIsNegative: boolean
  periodStart: string
  periodEnd: string
  rules: MerchantRule[]
  existingExpenses: Expense[]
  /** Bills already in Leftly, so a bill you added is not imported again as spending. */
  existingBills?: Bill[]
  availableCategories: BudgetCategory[]
}): ImportPreview {
  const { parsed, columns, spendingIsNegative, periodStart, periodEnd, rules, existingExpenses, existingBills = [], availableCategories } = params
  const rows: ImportRow[] = []
  let skippedIncome = 0
  let skippedOutsidePeriod = 0
  let skippedUnreadable = 0

  parsed.rows.forEach((cells, index) => {
    const date = parseCsvDate(cells[columns.date] ?? '')
    const name = (cells[columns.description] ?? '').replace(/\s+/g, ' ').trim()
    let spent: number | null = null

    if (columns.debit !== null || columns.credit !== null) {
      const debit = columns.debit !== null ? parseCsvAmount(cells[columns.debit] ?? '') : null
      const credit = columns.credit !== null ? parseCsvAmount(cells[columns.credit] ?? '') : null
      if (debit !== null && debit !== 0) spent = Math.abs(debit)
      else if (credit !== null && credit !== 0) spent = -Math.abs(credit)
      else if (columns.amount === null) spent = null
    }
    if (spent === null && columns.amount !== null) {
      const amount = parseCsvAmount(cells[columns.amount] ?? '')
      if (amount !== null) spent = spendingIsNegative ? -amount : amount
    }

    if (!date || !name || spent === null || spent === 0) {
      skippedUnreadable += 1
      return
    }
    if (spent < 0) {
      skippedIncome += 1
      return
    }
    if (date < periodStart || date > periodEnd) {
      skippedOutsidePeriod += 1
      return
    }

    const rule = findMerchantRule(name, rules)
    const category = rule && availableCategories.includes(rule.category) ? rule.category : FALLBACK_CATEGORY
    rows.push({
      key: `${index}`,
      date,
      name,
      amount: spent,
      category,
      matchedRule: Boolean(rule) && category === rule?.category,
      duplicate: false,
    })
  })

  const duplicates = markDuplicates(rows, existingExpenses, existingBills)
  for (const row of rows) row.duplicate = duplicates.has(row.key)
  rows.sort((a, b) => b.date.localeCompare(a.date))
  return { rows, skippedIncome, skippedOutsidePeriod, skippedUnreadable }
}

/** Turn the chosen preview rows into saved expenses. */
export function importRowsToExpenses(rows: ImportRow[], accountId: string | undefined, createdAt = new Date().toISOString(), importBatchId: string = crypto.randomUUID()): Expense[] {
  return rows.map((row) => ({
    id: crypto.randomUUID(),
    name: row.name,
    amount: row.amount,
    date: row.date,
    category: row.category,
    source: 'manual' as const,
    importBatchId,
    createdAt,
    ...(accountId ? { accountId } : {}),
  }))
}

/** Keep saved rules pointing at a category after it is renamed or replaced. */
export function renameRuleCategory(rules: MerchantRule[], from: BudgetCategory, to: BudgetCategory): MerchantRule[] {
  return rules.some((rule) => rule.category === from) ? rules.map((rule) => (rule.category === from ? { ...rule, category: to } : rule)) : rules
}

export type ImportBatchSummary = { batchId: string; count: number; total: number; importedAt: string; firstDate: string; lastDate: string }

/** The most recent import still in your expenses, or null when there is none to undo. */
export function findLastImportBatch(expenses: Expense[]): ImportBatchSummary | null {
  const batches = new Map<string, ImportBatchSummary>()
  for (const expense of expenses) {
    if (!expense.importBatchId) continue
    const existing = batches.get(expense.importBatchId)
    const importedAt = expense.createdAt ?? ''
    if (!existing) {
      batches.set(expense.importBatchId, { batchId: expense.importBatchId, count: 1, total: expense.amount, importedAt, firstDate: expense.date, lastDate: expense.date })
    } else {
      existing.count += 1
      existing.total += expense.amount
      if (importedAt > existing.importedAt) existing.importedAt = importedAt
      if (expense.date < existing.firstDate) existing.firstDate = expense.date
      if (expense.date > existing.lastDate) existing.lastDate = expense.date
    }
  }
  let latest: ImportBatchSummary | null = null
  for (const batch of batches.values()) {
    if (!latest || batch.importedAt > latest.importedAt) latest = batch
  }
  return latest ? { ...latest, total: Math.round(latest.total * 100) / 100 } : null
}
