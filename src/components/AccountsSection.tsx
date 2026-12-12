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
import { ComingSoon, Field, HeroCard, IconTile } from './ui'
import { icons } from './iconSet'

type Draft = { name: string; kind: AccountKind; balance: string }
const EMPTY_DRAFT: Draft = { name: '', kind: 'checking', balance: '' }
const KIND_ORDER: AccountKind[] = ['checking', 'savings', 'cash', 'credit']
const KIND_ICON: Record<AccountKind, keyof typeof icons> = { checking: 'bank', savings: 'piggy', cash: 'cash', credit: 'card' }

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
  subscriptionCount,
  onOpenSubscriptions,
  formatCurrency,
}: {
  accounts: Account[]
  onAdd: (account: Account) => void
  onUpdate: (account: Account) => void
  onDelete: (account: Account) => void
  subscriptionCount: number
  onOpenSubscriptions: () => void
  formatCurrency: (value: number) => string
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState('')
  const [view, setView] = useState<'accounts' | 'banks'>('accounts')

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
      <div role="group" aria-label="Accounts view" className="grid grid-cols-2 gap-1 rounded-full border border-cyan-400/10 bg-slate-950/50 p-1">
        {([
          ['accounts', 'Accounts', icons.bank],
          ['banks', 'Banks', icons.link],
        ] as const).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold transition ${
              view === key ? 'bg-cyan-400/15 text-cyan-100 shadow-[inset_0_0_0_1px_rgba(98,233,184,0.25)]' : 'text-slate-400 hover:text-white'
            }`}
          >
            <span className="shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]" aria-hidden="true">{icon}</span>
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {view === 'banks' ? (
        <section className="leftly-glass grid gap-4 p-4" aria-label="Connected banks">
          <div className="flex items-start gap-3">
            <IconTile>{icons.link}</IconTile>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-white">Connect your banks</h3>
                <ComingSoon />
              </div>
              <p className="mt-1.5 text-sm leading-6 text-slate-400">
                Someday you will be able to link a bank so balances and spending fill in on their own. It will always be optional.
              </p>
            </div>
          </div>
          <p className="rounded-2xl border border-cyan-400/10 bg-slate-950/40 p-3 text-sm leading-6 text-slate-300">
            For now, type in each balance on the Accounts tab. Your balances stay on this device and Leftly works fully without a bank link.
          </p>
          <button type="button" onClick={() => setView('accounts')} className="button-secondary w-full sm:w-auto sm:justify-self-start">
            Back to accounts
          </button>
        </section>
      ) : (
        <>
          {accounts.length > 0 ? (
            <HeroCard
              label="Net worth"
              value={formatCurrency(summary.netWorth)}
              caption="What you have minus what you owe on credit cards."
            >
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-cyan-200/10 bg-slate-950/35 px-3 py-2.5">
                  <p className="text-[11px] text-cyan-100">You have</p>
                  <p className="mt-0.5 text-base font-semibold text-white">{formatCurrency(summary.assets)}</p>
                </div>
                <div className="rounded-2xl border border-cyan-200/10 bg-slate-950/35 px-3 py-2.5">
                  <p className="text-[11px] text-cyan-100">You owe</p>
                  <p className="mt-0.5 text-base font-semibold text-white">{formatCurrency(summary.debts)}</p>
                </div>
              </div>
              <p className="mt-3 flex items-center gap-2 text-xs text-cyan-100">
                Bank sync <ComingSoon />
              </p>
            </HeroCard>
          ) : null}

          <section className="leftly-glass p-4" aria-label="Your accounts">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white">Your accounts</h3>
                <p className="mt-1 text-xs leading-5 text-slate-400">Tap an account to update its balance, rename it or delete it.</p>
              </div>
              <button type="button" onClick={openNew} className="leftly-pill shrink-0" aria-label="Add account">
                <span aria-hidden="true">+</span> Add
              </button>
            </div>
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
                      icon={icons[KIND_ICON[account.kind]]}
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
          </section>

          <section className="leftly-glass p-4" aria-label="Subscriptions">
            <div className="flex items-start gap-3">
              <IconTile>{icons.calendar}</IconTile>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white">Subscriptions</h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-400">
                  {subscriptionCount > 0
                    ? `Tracking ${subscriptionCount} active ${subscriptionCount === 1 ? 'subscription' : 'subscriptions'}.`
                    : 'Keep track of Netflix, Spotify, your gym and what they cost each month.'}
                </p>
              </div>
            </div>
            <button type="button" onClick={onOpenSubscriptions} className="button-secondary mt-3 w-full sm:w-auto">
              Open Subscriptions
            </button>
          </section>
        </>
      )}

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
            <input enterKeyHint="done"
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
