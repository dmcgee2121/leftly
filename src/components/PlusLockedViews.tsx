import { useMemo, useState } from 'react'
import { ConfirmActionOverlay } from './ConfirmActionOverlay'
import { findLastImportBatch } from '../lib/csvImport'
import { summarizeDebts, type Debt } from '../lib/debt'
import { formatDateLabel } from '../lib/dateLabels'
import type { Expense } from '../types/budget'

/** What a person without Plus still sees on Debt payoff: their saved debts, read-only. Nothing here edits or deletes. */
export function DebtReadOnlyList({ debts, formatCurrency }: { debts: Debt[]; formatCurrency: (value: number) => string }) {
  const summary = summarizeDebts(debts)
  return (
    <section className="leftly-glass grid gap-3 p-4" aria-label="Your saved debts">
      <div>
        <p className="text-sm font-semibold text-white">Your saved debts</p>
        <p className="mt-1 text-sm leading-6 text-slate-400">
          {debts.length === 0
            ? 'No debts saved.'
            : `${summary.count} ${summary.count === 1 ? 'debt' : 'debts'}, ${formatCurrency(summary.balance)} owed, ${formatCurrency(summary.minPayments)} in minimum payments.`}
        </p>
      </div>
      {debts.length > 0 ? (
        <ul className="grid gap-2">
          {debts.map((debt) => (
            <li key={debt.id} className="flex min-w-0 items-start justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
              <span className="min-w-0 break-words text-sm font-semibold text-white">{debt.name}</span>
              <span className="shrink-0 text-right text-sm text-slate-300">
                {formatCurrency(debt.balance)}
                <span className="block text-xs text-slate-400">Minimum {formatCurrency(debt.minPayment)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

/** What a person without Plus still has on Import: the Undo for the last import. Their imported expenses stay in Money Out. */
export function ImportUndoOnly({
  expenses,
  formatCurrency,
  onUndoImport,
}: {
  expenses: Expense[]
  formatCurrency: (value: number) => string
  onUndoImport: (batchId: string) => void
}) {
  const lastImport = useMemo(() => findLastImportBatch(expenses), [expenses])
  const [confirmUndo, setConfirmUndo] = useState(false)
  if (!lastImport) return null
  return (
    <>
      <section className="leftly-glass grid gap-3 p-4" aria-label="Last import">
        <div>
          <p className="text-sm font-semibold text-white">Last import</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">
            {lastImport.count} {lastImport.count === 1 ? 'expense' : 'expenses'}, {formatCurrency(lastImport.total)} total, dated {formatDateLabel(lastImport.firstDate)}
            {lastImport.lastDate !== lastImport.firstDate ? ` to ${formatDateLabel(lastImport.lastDate)}` : ''}. These stay in Money Out. Imported something by mistake? You can remove that whole import in one step.
          </p>
        </div>
        <button type="button" className="button-secondary w-full sm:w-auto" onClick={() => setConfirmUndo(true)}>Undo last import</button>
      </section>
      <ConfirmActionOverlay
        isOpen={confirmUndo}
        title="Undo last import?"
        description="This removes every expense from that import. Anything you added by hand stays."
        details={[{ label: 'Expenses', value: String(lastImport.count) }, { label: 'Total', value: formatCurrency(lastImport.total) }]}
        confirmLabel="Remove import"
        onCancel={() => setConfirmUndo(false)}
        onConfirm={() => {
          onUndoImport(lastImport.batchId)
          setConfirmUndo(false)
        }}
      />
    </>
  )
}
