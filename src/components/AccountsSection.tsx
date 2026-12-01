import { useState, type FormEvent } from 'react'
import {
  ACCOUNT_KINDS,
  STALE_BALANCE_DAYS,
  daysSince,
  getAccountKindLabel,
  isDebtAccount,
  localToday,
  parseBalanceInput,
  summarizeAccounts,
} from '../lib/accounts'
import { formatDateLabel } from '../lib/dateLabels'
import type { Account, AccountKind } from '../types/budget'
import { AppOverlay } from './AppOverlay'
import { ItemRow } from './ItemRow'
import { Field } from './ui'

type Draft = { name: string; kind: AccountKind; balance: string }
const EMPTY_DRAFT: Draft = { name: '', kind: 'checking', balance: '' }
const KIND_ORDER: AccountKind[] = ['checking', 'savings', 'cash', 'credit']

function updatedLabel(account: Account) {
  const days = daysSince(account.balanceUpdatedOn)
  if (days === null) return 'Not updated yet'
  if (days <= 0) return 'Updated today'
  if (days === 1) return 'Updated yesterday'
  return `Updated ${formatDateLabel(account.balanceUpdatedOn)}`
}

export function AccountsSection({
  accounts,
  onAdd,
  onUpdate,
  onDelete,
  formatCurrency,
}: {
  accounts: Account[]
  onAdd: (account: Account) => void
  onUpdate: (account: Account) => void
  onDelete: (account: Account) => void
  formatCurrency: (value: number) => string
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState('')

  const summary = summarizeAccounts(accounts)
  const sorted = [...accounts].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name),
  )
  const editing = editingId ? accounts.find((account) => account.id === editingId) ?? null : null

  function openNew() {
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
    setError('')
    setIsFormOpen(true)
  }

  function openEdit(account: Account) {
    setEditingId(account.id)
    setDraft({ name: account.name, kind: account.kind, balance: account.balance.toFixed(2) })
    setError('')
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setEditingId(null)
    setError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) {
      setError('Give the account a name, like "Chase checking".')
      return
    }
    const balance = parseBalanceInput(draft.balance)
    if (balance === null) {
      setError('Enter the balance as a number, like 1250.50.')
      return
    }
    // Saving means "this balance is current", so the updated date is always today.
    const balanceUpdatedOn = localToday()
    if (editing) {
      onUpdate({ ...editing, name, kind: draft.kind, balance, balanceUpdatedOn })
    } else {
      onAdd({ id: crypto.randomUUID(), name, kind: draft.kind, balance, balanceUpdatedOn, createdAt: new Date().toISOString() })
    }
    closeForm()
  }

  const isDebt = draft.kind === 'credit'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm leading-6 text-slate-400">
        Keep a running balance for each account. Type balances in for now; bank linking can update them later.
      </p>

      {accounts.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="leftly-shell-soft col-span-2 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Net worth</p>
            <p className={`mt-1 text-3xl font-semibold tracking-[-0.03em] ${summary.netWorth < 0 ? 'text-rose-300' : 'text-white'}`}>
              {formatCurrency(summary.netWorth)}
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-400">What you have minus what you owe on credit cards.</p>
          </div>
          <div className="leftly-shell-soft p-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">You have</p>
            <p className="mt-1 text-lg font-semibold text-white">{formatCurrency(summary.assets)}</p>
          </div>
          <div className="leftly-shell-soft p-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">You owe</p>
            <p className="mt-1 text-lg font-semibold text-white">{formatCurrency(summary.debts)}</p>
          </div>
        </div>
      ) : null}

      <button type="button" onClick={openNew} className="button-primary w-full sm:w-auto sm:justify-self-start">
        Add account
      </button>

      <div className="leftly-shell-soft p-4">
        <h3 className="text-sm font-semibold text-white">Your accounts</h3>
        <p className="mt-1 text-sm leading-6 text-slate-400">Tap an account to update its balance, rename it or delete it.</p>
        {sorted.length === 0 ? (
          <div className="leftly-empty mt-4">
            <p className="text-sm font-medium text-white">No accounts yet</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Add your checking, savings, credit cards and cash to see your net worth in one place.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5">
            {sorted.map((account) => {
              const days = daysSince(account.balanceUpdatedOn)
              const stale = days === null || days > STALE_BALANCE_DAYS
              return (
                <ItemRow
                  key={account.id}
                  title={account.name}
                  subtitle={`${getAccountKindLabel(account.kind)} · ${updatedLabel(account)}`}
                  amount={isDebtAccount(account) ? `−${formatCurrency(account.balance)}` : formatCurrency(account.balance)}
                  status={stale ? 'Needs update' : isDebtAccount(account) ? 'Owed' : undefined}
                  statusTone={stale ? 'warning' : 'muted'}
                  onOpen={() => openEdit(account)}
                  openLabel={`Edit account ${account.name}`}
                />
              )
            })}
          </div>
        )}
      </div>

      <AppOverlay
        id="leftly-account-overlay"
        isOpen={isFormOpen}
        title={editing ? 'Update account' : 'Add account'}
        description={editing ? 'Change the balance to what your bank shows today.' : 'A checking, savings, credit card or cash account.'}
        desktopPresentation="dialog"
        closeLabel="Close account"
        onClose={closeForm}
      >
        <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
          <Field label="Account name">
            <input
              type="text"
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              placeholder="Chase checking"
              autoComplete="off"
              maxLength={60}
            />
          </Field>
          <Field label="Type">
            <select value={draft.kind} onChange={(event) => setDraft((current) => ({ ...current, kind: event.target.value as AccountKind }))}>
              {ACCOUNT_KINDS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={isDebt ? 'Amount owed' : 'Current balance'}>
            <input
              type="text"
              inputMode="decimal"
              value={draft.balance}
              onChange={(event) => setDraft((current) => ({ ...current, balance: event.target.value }))}
              placeholder={isDebt ? '320.00' : '1250.00'}
              autoComplete="off"
            />
          </Field>
          {isDebt ? <p className="-mt-2 text-xs leading-5 text-slate-400">Enter what you owe as a positive number. Leftly subtracts it from your net worth.</p> : null}
          {error ? (
            <p className="leftly-banner-danger" role="alert">
              {error}
            </p>
          ) : null}
          {editing ? (
            <button
              type="button"
              onClick={() => {
                const target = editing
                closeForm()
                onDelete(target)
              }}
              className="justify-self-center text-sm font-semibold text-rose-300 hover:text-rose-200"
            >
              Delete account
            </button>
          ) : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={closeForm} className="button-secondary w-full sm:w-auto">
                Cancel
              </button>
              <button type="submit" className="button-primary w-full sm:w-auto">
                {editing ? 'Save balance' : 'Add account'}
              </button>
            </div>
          </div>
        </form>
      </AppOverlay>
    </div>
  )
}
