import { useMemo, useRef, useState } from 'react'
import { ConfirmActionOverlay } from './ConfirmActionOverlay'
import { Field, FormMessage } from './ui'
import {
  buildImportPreview,
  detectColumns,
  guessSpendingIsNegative,
  findLastImportBatch,
  importRowsToExpenses,
  parseCsv,
  suggestKeyword,
  upsertMerchantRule,
  type MerchantRule,
  type ParsedCsv,
} from '../lib/csvImport'
import { formatDateLabel } from '../lib/dateLabels'
import type { Account, Bill, BudgetCategory, BudgetPeriod, Expense } from '../types/budget'

const MAX_FILE_BYTES = 2 * 1024 * 1024

export function ImportCsvSection({
  payPeriod,
  expenses,
  bills,
  accounts,
  categories,
  rules,
  formatCurrency,
  onImport,
  onUndoImport,
}: {
  payPeriod: BudgetPeriod | null
  expenses: Expense[]
  bills: Bill[]
  accounts: Account[]
  categories: BudgetCategory[]
  rules: MerchantRule[]
  formatCurrency: (value: number) => string
  onImport: (newExpenses: Expense[], nextRules: MerchantRule[]) => void
  onUndoImport: (batchId: string) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [parsed, setParsed] = useState<ParsedCsv | null>(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [spendingIsNegative, setSpendingIsNegative] = useState(true)
  const [accountId, setAccountId] = useState('')
  const [remember, setRemember] = useState(true)
  const [included, setIncluded] = useState<Record<string, boolean>>({})
  const [chosenCategory, setChosenCategory] = useState<Record<string, BudgetCategory>>({})

  const lastImport = useMemo(() => findLastImportBatch(expenses), [expenses])
  const [confirmUndo, setConfirmUndo] = useState(false)

  const columns = useMemo(() => (parsed ? detectColumns(parsed.headers) : null), [parsed])

  const preview = useMemo(() => {
    if (!parsed || !columns || !payPeriod) return null
    return buildImportPreview({
      parsed,
      columns,
      spendingIsNegative,
      periodStart: payPeriod.startDate,
      periodEnd: payPeriod.endDate,
      rules,
      existingExpenses: expenses,
      existingBills: bills,
      availableCategories: categories,
    })
  }, [bills, categories, columns, expenses, parsed, payPeriod, rules, spendingIsNegative])

  const rows = useMemo(
    () => (preview ? preview.rows.map((row) => ({ ...row, finalCategory: chosenCategory[row.key] ?? row.category, isIncluded: included[row.key] ?? !row.duplicate })) : []),
    [chosenCategory, included, preview],
  )
  const selected = rows.filter((row) => row.isIncluded)
  const selectedTotal = selected.reduce((sum, row) => sum + row.amount, 0)

  function reset() {
    setParsed(null)
    setFileName('')
    setError('')
    setIncluded({})
    setChosenCategory({})
    if (fileInput.current) fileInput.current.value = ''
  }

  async function handleFile(file: File | null) {
    if (!file) return
    reset()
    if (file.size > MAX_FILE_BYTES) {
      setError('That file is larger than 2 MB. Export a shorter date range from your bank and try again.')
      return
    }
    try {
      const next = parseCsv(await file.text())
      if (!detectColumns(next.headers)) {
        setError('We could not find Date, Description and Amount columns. Check that the first row of the file has column names.')
        return
      }
      if (next.rows.length === 0) {
        setError('That file has no transactions in it.')
        return
      }
      setParsed(next)
      setFileName(file.name)
      setSpendingIsNegative(guessSpendingIsNegative(next, detectColumns(next.headers)!))
    } catch {
      setError('We could not read that file. Nothing was changed.')
    }
  }

  function handleImport() {
    if (selected.length === 0) return
    const validAccount = accounts.some((account) => account.id === accountId) ? accountId : undefined
    const newExpenses = importRowsToExpenses(
      selected.map((row) => ({ ...row, category: row.finalCategory })),
      validAccount,
    )
    let nextRules = rules
    if (remember) {
      for (const row of selected) {
        if (row.finalCategory !== row.category) {
          const keyword = suggestKeyword(row.name)
          if (keyword) nextRules = upsertMerchantRule(nextRules, keyword, row.finalCategory)
        }
      }
    }
    onImport(newExpenses, nextRules)
    reset()
  }

  if (!payPeriod) {
    return (
      <div className="leftly-glass p-4">
        <p className="text-sm leading-6 text-slate-400">Set up your paycheck on the Overview first. Imported transactions are added to your current pay period.</p>
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      {lastImport ? (
        <section className="leftly-glass grid gap-3 p-4" aria-label="Last import">
          <div>
            <p className="text-sm font-semibold text-white">Last import</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              {lastImport.count} {lastImport.count === 1 ? 'expense' : 'expenses'}, {formatCurrency(lastImport.total)} total, dated {formatDateLabel(lastImport.firstDate)}
              {lastImport.lastDate !== lastImport.firstDate ? ` to ${formatDateLabel(lastImport.lastDate)}` : ''}. Imported something by mistake? You can remove that whole import in one step.
            </p>
          </div>
          <button type="button" className="button-secondary w-full sm:w-auto" onClick={() => setConfirmUndo(true)}>Undo last import</button>
        </section>
      ) : null}
      <ConfirmActionOverlay
        isOpen={confirmUndo && lastImport !== null}
        title="Undo last import?"
        description="This removes every expense from that import. Anything you added by hand stays."
        details={lastImport ? [{ label: 'Expenses', value: String(lastImport.count) }, { label: 'Total', value: formatCurrency(lastImport.total) }] : []}
        confirmLabel="Remove import"
        onCancel={() => setConfirmUndo(false)}
        onConfirm={() => {
          if (lastImport) onUndoImport(lastImport.batchId)
          setConfirmUndo(false)
        }}
      />
      <section className="leftly-glass grid gap-3 p-4" aria-label="Choose a file">
        <p className="text-sm leading-6 text-slate-400">
          Download a CSV from your bank’s website, then pick it here. The file is read on this device only and nothing is saved until you tap Import. Only spending inside your current pay period ({formatDateLabel(payPeriod.startDate)} to {formatDateLabel(payPeriod.endDate)}) is brought in.
        </p>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Bank CSV file"
          onChange={(event) => void handleFile(event.target.files?.[0] ?? null)}
        />
        <button type="button" className="button-primary w-full" onClick={() => fileInput.current?.click()}>
          {parsed ? 'Choose a different file' : 'Choose CSV file'}
        </button>
        {error ? <FormMessage>{error}</FormMessage> : null}
      </section>

      {preview ? (
        <>
          <section className="leftly-glass grid gap-3 p-4" aria-label="Import settings">
            <p className="text-sm font-semibold text-white">{fileName}</p>
            <p className="text-sm leading-6 text-slate-400">
              {preview.rows.length} spending {preview.rows.length === 1 ? 'transaction' : 'transactions'} found
              {preview.skippedIncome > 0 ? `, ${preview.skippedIncome} ${preview.skippedIncome === 1 ? 'deposit or refund' : 'deposits or refunds'} skipped` : ''}
              {preview.skippedOutsidePeriod > 0 ? `, ${preview.skippedOutsidePeriod} outside this pay period skipped` : ''}
              {preview.skippedUnreadable > 0 ? `, ${preview.skippedUnreadable} unreadable {preview.skippedUnreadable === 1 ? 'row' : 'rows'} skipped` : ''}.
            </p>
            <label className="flex items-start gap-3 text-sm text-slate-200">
              <input type="checkbox" className="mt-1" checked={spendingIsNegative} onChange={(event) => { setSpendingIsNegative(event.target.checked); setIncluded({}); setChosenCategory({}) }} />
              <span>Spending shows as negative numbers in this file. Turn this off if your bank shows spending as positive.</span>
            </label>
            {accounts.length > 0 ? (
              <Field label="Account these came from">
                <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
                  <option value="">No account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name}</option>
                  ))}
                </select>
              </Field>
            ) : null}
            <label className="flex items-start gap-3 text-sm text-slate-200">
              <input type="checkbox" className="mt-1" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              <span>Remember the categories I change, so the same merchant is sorted automatically next time.</span>
            </label>
          </section>

          {rows.length === 0 ? (
            <div className="leftly-glass p-4"><p className="text-sm leading-6 text-slate-400">Nothing to import from this file for your current pay period.</p></div>
          ) : (
            <ul className="grid gap-2" aria-label="Transactions to import">
              {rows.map((row) => (
                <li key={row.key} className="leftly-glass grid gap-2 p-3">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={row.isIncluded}
                      aria-label={`Import ${row.name}`}
                      onChange={(event) => setIncluded((current) => ({ ...current, [row.key]: event.target.checked }))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-white">{row.name}</span>
                      <span className="block text-xs text-slate-400">
                        {formatDateLabel(row.date)}
                        {row.duplicate ? ' · Looks already added' : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(row.amount)}</span>
                  </label>
                  <select
                    aria-label={`Category for ${row.name}`}
                    value={row.finalCategory}
                    onChange={(event) => setChosenCategory((current) => ({ ...current, [row.key]: event.target.value }))}
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-2">
            <button type="button" className="button-primary w-full" disabled={selected.length === 0} onClick={handleImport}>
              {selected.length === 0 ? 'Nothing selected' : `Import ${selected.length} ${selected.length === 1 ? 'expense' : 'expenses'} · ${formatCurrency(selectedTotal)}`}
            </button>
            <button type="button" className="button-secondary w-full" onClick={reset}>Cancel</button>
          </div>
        </>
      ) : null}
    </div>
  )
}
