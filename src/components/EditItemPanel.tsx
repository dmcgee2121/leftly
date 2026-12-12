import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Account, Bill, BudgetCategory, Expense } from '../types/budget'
import { getAccountKindLabel, localToday } from '../lib/accounts'
import { Field } from './ui'

const buttonStyles = {
  primary: 'button-primary',
  secondary: 'button-secondary',
}

export type EditTarget =
  | {
      kind: 'bill'
      item: Bill
    }
  | {
      kind: 'expense'
      item: Expense
    }

type EditDraft = {
  name: string
  amount: string
  category: BudgetCategory
  dueDate: string
  date: string
  isPaid: boolean
  accountId: string
  notes: string
}

export function EditItemPanel({
  target,
  categories,
  accounts = [],
  isOpen,
  onClose,
  onSaveBill,
  onSaveExpense,
  onDelete,
  repeatingItemName,
  onEditRepeatingItem,
}: {
  target: EditTarget | null
  categories: BudgetCategory[]
  accounts?: Account[]
  isOpen: boolean
  onClose: () => void
  onSaveBill: (bill: Bill) => void
  onSaveExpense: (expense: Expense) => void
  onDelete?: (target: EditTarget) => void
  /** Set when this line comes from a repeating item: its name, and how to open it for editing. */
  repeatingItemName?: string
  onEditRepeatingItem?: () => void
}) {
  const initialDraft: EditDraft = target
    ? target.kind === 'bill'
      ? {
          name: target.item.name,
          amount: String(target.item.amount),
          category: target.item.category,
          dueDate: target.item.dueDate,
          date: '',
          isPaid: target.item.isPaid,
          accountId: target.item.accountId ?? '',
          notes: target.item.notes ?? '',
        }
      : {
          name: target.item.name,
          amount: String(target.item.amount),
          category: target.item.category,
          dueDate: '',
          date: target.item.date,
          isPaid: false,
          accountId: target.item.accountId ?? '',
          notes: target.item.notes ?? '',
        }
    : {
        name: '',
        amount: '',
        category: 'Other / Misc',
        dueDate: '',
        date: '',
        isPaid: false,
        accountId: '',
        notes: '',
      }

  const [draft, setDraft] = useState<EditDraft>(initialDraft)
  const [error, setError] = useState('')

  function validateDraft() {
    const amount = Number(draft.amount)
    if (!draft.name.trim()) {
      setError('Name is required.')
      return false
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Amount must be greater than 0.')
      return false
    }
    if (!draft.category) {
      setError('Category is required.')
      return false
    }
    if (target?.kind === 'bill' && !draft.dueDate) {
      setError('Due date is required.')
      return false
    }
    if (target?.kind === 'expense' && !draft.date) {
      setError('Date is required.')
      return false
    }

    setError('')
    return true
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!validateDraft() || !target) {
      return
    }

    const amount = Number(draft.amount)
    if (target.kind === 'bill') {
      onSaveBill({
        ...target.item,
        name: draft.name.trim(),
        amount,
        dueDate: draft.dueDate,
        category: draft.category,
        isPaid: draft.isPaid,
        // Local calendar day, not UTC (same rule as the paid tick).
        paidDate: draft.isPaid ? target.item.paidDate ?? localToday() : null,
        accountId: draft.accountId || undefined,
        notes: draft.notes.trim() || undefined,
      })
    } else {
      onSaveExpense({
        ...target.item,
        name: draft.name.trim(),
        amount,
        date: draft.date,
        category: draft.category,
        accountId: draft.accountId || undefined,
        notes: draft.notes.trim() || undefined,
      })
    }

    onClose()
  }

  if (!isOpen || !target) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-3 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close edit panel"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section className="leftly-sheet max-w-2xl">
        <div className="flex flex-col gap-3 border-b border-slate-800/70 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Edit details</p>
            <h3 className="mt-1 text-lg font-semibold text-white">{target.item.name}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Update the details below, then save to keep this pay period accurate.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge>{target.kind === 'bill' ? 'Bill' : 'Expense'}</Badge>
              {target.kind === 'bill' && target.item.source === 'recurring' ? <Badge muted>Repeating items</Badge> : null}
              {target.kind === 'expense' && target.item.source === 'recurring' ? (
                <Badge muted>{target.item.setAsideForTemplateId ? 'Set-aside' : target.item.isPlanned ? 'Planned spending' : 'Repeating items'}</Badge>
              ) : null}
            </div>
          </div>
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancel
          </button>
        </div>

        {repeatingItemName && onEditRepeatingItem ? (
          <div className="mt-4 rounded-2xl border border-slate-800/80 bg-slate-950/55 p-3">
            <p className="text-sm text-slate-300">
              This line comes from the repeating item <strong className="text-white">{repeatingItemName}</strong>. Change its name, amount, day or skip it there.
            </p>
            <button type="button" onClick={onEditRepeatingItem} className={`${buttonStyles.secondary} mt-2 w-full sm:w-auto`}>
              Edit repeating item
            </button>
          </div>
        ) : null}

        <form className="mt-4 grid gap-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name" required error={error ? 'edit-item-error' : undefined}>
              <input autoComplete="off"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder={target.kind === 'bill' ? 'Rent' : 'Groceries'}
              />
            </Field>
            <Field label="Amount" required error={error ? 'edit-item-error' : undefined}>
              <input inputMode="decimal" autoComplete="off" enterKeyHint="done"
                type="number"
                min="0"
                step="0.01"
                value={draft.amount}
                onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
                placeholder="1200"
              />
            </Field>
            <Field label={target.kind === 'bill' ? 'Due date' : 'Date'}>
              <input
                type="date"
                value={target.kind === 'bill' ? draft.dueDate : draft.date}
                onChange={(event) =>
                  setDraft(target.kind === 'bill' ? { ...draft, dueDate: event.target.value } : { ...draft, date: event.target.value })
                }
              />
            </Field>
            <Field label="Category">
              <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as BudgetCategory })}>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {accounts.length > 0 || draft.accountId ? (
            <Field label={target.kind === 'bill' ? 'Paid from' : 'Account'}>
              <select value={draft.accountId} onChange={(event) => setDraft({ ...draft, accountId: event.target.value })}>
                <option value="">No account</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} ({getAccountKindLabel(account.kind)})
                  </option>
                ))}
                {draft.accountId && !accounts.some((account) => account.id === draft.accountId) ? (
                  <option value={draft.accountId}>Deleted account</option>
                ) : null}
              </select>
            </Field>
          ) : null}

          <Field label="Notes">
            <input autoComplete="off"
              value={draft.notes}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              placeholder="Optional"
              maxLength={200}
            />
          </Field>

          {target.kind === 'bill' ? (
            <label className="leftly-selection-card">
              <input
                type="checkbox"
                checked={draft.isPaid}
                onChange={(event) => setDraft({ ...draft, isPaid: event.target.checked })}
                className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
              />
              <span>
                <span className="block font-semibold">Paid</span>
                <span className="mt-1 block text-sm leading-6 text-slate-400">
                  Turning this on marks the bill paid. Turning it off clears the paid date.
                </span>
              </span>
            </label>
          ) : null}

          {error ? (
            <p id="edit-item-error" className="leftly-banner-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="leftly-sheet-footer">
            <div className="leftly-action-grid">
              <button type="button" onClick={onClose} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
                Close
              </button>
              <button type="submit" className={`${buttonStyles.primary} w-full sm:w-auto`}>
                {target.kind === 'bill' ? 'Save bill' : 'Save expense'}
              </button>
            </div>
            {onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onDelete(target)
                }}
                className="mt-3 w-full rounded-xl py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300"
              >
                {target.kind === 'bill' ? 'Delete bill' : 'Delete expense'}
              </button>
            ) : null}
          </div>
        </form>
      </section>
    </div>
  )
}

function Badge({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <span className={`leftly-chip ${muted ? 'leftly-chip-muted' : 'leftly-chip-default'}`}>{children}</span>
}
