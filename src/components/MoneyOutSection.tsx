import { useMemo, useState, type ReactNode } from 'react'
import { filterMoneyOut, groupMoneyOut, MONEY_OUT_FILTERS, sumCounts, type MoneyOutFilter, type MoneyOutLine } from '../lib/moneyOut'
import type { Account, Bill, Expense } from '../types/budget'
import { ItemRow, PaidToggle } from './ItemRow'
import { Field, SuccessMessage } from './ui'

// Money Out: one list of everything leaving this paycheck (bills, saving up, spending, subscription renewals).
// Replaces the separate Bills, Expenses and Transactions screens (Proposal 03, release 2).
export function MoneyOutSection({
  lines,
  accounts,
  filter,
  onFilterChange,
  hasPayPeriod,
  status,
  formatCurrency,
  formatDate,
  onEditBill,
  onEditExpense,
  onToggleBillPaid,
  onOpenSubscriptions,
  onAddExpense,
  onAddBill,
  onAddRepeatingBill,
  onAddSubscription,
}: {
  lines: MoneyOutLine[]
  accounts: Account[]
  filter: MoneyOutFilter
  onFilterChange: (filter: MoneyOutFilter) => void
  hasPayPeriod: boolean
  status?: string
  formatCurrency: (value: number) => string
  formatDate: (value: string) => string
  onEditBill: (bill: Bill) => void
  onEditExpense: (expense: Expense) => void
  onToggleBillPaid: (billId: string) => void
  onOpenSubscriptions: () => void
  onAddExpense: () => void
  onAddBill: () => void
  /** Opens the Repeating items add form (a bill or planned spending that comes back). */
  onAddRepeatingBill: () => void
  /** Opens the Subscriptions add form. */
  onAddSubscription: () => void
}) {
  const [query, setQuery] = useState('')
  const visible = useMemo(() => filterMoneyOut(lines, accounts, { filter, query }), [lines, accounts, filter, query])
  const groups = useMemo(() => groupMoneyOut(visible), [visible])
  const accountNames = useMemo(() => new Map(accounts.map((account) => [account.id, account.name])), [accounts])
  const total = sumCounts(lines)
  const shownTotal = sumCounts(visible)
  const isFiltered = filter !== 'all' || query.trim() !== ''
  const bills = lines.filter((line) => line.kind === 'bill')
  const paidBills = bills.filter((line) => line.kind === 'bill' && line.item.isPaid).length

  function details(parts: Array<string | null | undefined | false>) {
    return parts.filter(Boolean).join(' · ')
  }

  function renderLine(line: MoneyOutLine): ReactNode {
    if (line.kind === 'bill') {
      const bill = line.item
      const account = bill.accountId ? accountNames.get(bill.accountId) : undefined
      return (
        <ItemRow
          key={line.key}
          title={bill.name}
          subtitle={details([
            `Due ${formatDate(bill.dueDate)}`,
            // First, so it is not cut off: why this bill counts for less than its amount.
            line.covered > 0 && `${formatCurrency(line.covered)} from savings`,
            bill.isEstimate && 'Estimate',
            bill.source === 'recurring' && 'Repeats',
            bill.carriedOverFromPayPeriodId && 'Carried over',
            bill.category,
            account,
          ])}
          amount={formatCurrency(bill.amount)}
          status={bill.isPaid ? (bill.paidDate ? `Paid ${formatDate(bill.paidDate)}` : 'Paid') : 'Unpaid'}
          statusTone={bill.isPaid ? 'success' : 'warning'}
          onOpen={() => onEditBill(bill)}
          openLabel={`Edit bill ${bill.name}`}
          quickAction={<PaidToggle isPaid={bill.isPaid} name={bill.name} onToggle={() => onToggleBillPaid(bill.id)} />}
        />
      )
    }
    if (line.kind === 'subscription') {
      return (
        <ItemRow
          key={line.key}
          title={line.name}
          subtitle={details([`Renews ${formatDate(line.date)}`, 'Subscription'])}
          amount={formatCurrency(line.amount)}
          onOpen={onOpenSubscriptions}
          openLabel={`Open subscription ${line.name}`}
        />
      )
    }
    const expense = line.item
    const account = expense.accountId ? accountNames.get(expense.accountId) : undefined
    return (
      <ItemRow
        key={line.key}
        title={expense.name}
        subtitle={details([
          formatDate(expense.date),
          line.kind === 'set-aside' ? 'Saving up for a bill' : expense.category,
          account,
          expense.isPlanned && 'Planned',
          expense.notes,
        ])}
        amount={formatCurrency(expense.amount)}
        onOpen={() => onEditExpense(expense)}
        openLabel={`Edit ${line.kind === 'set-aside' ? 'set-aside' : 'expense'} ${expense.name}`}
      />
    )
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">{isFiltered ? 'Shown' : 'Money out'}</p>
          <p className="mt-1 text-lg font-semibold text-white" data-testid="money-out-total">
            {formatCurrency(isFiltered ? shownTotal : total)}
          </p>
          {isFiltered ? <p className="mt-0.5 text-xs text-slate-400">of {formatCurrency(total)}</p> : null}
        </div>
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Bills paid</p>
          <p className="mt-1 text-lg font-semibold text-white">
            {paidBills}
            <span className="text-sm font-medium text-slate-400"> of {bills.length}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button type="button" onClick={onAddExpense} disabled={!hasPayPeriod} className="button-primary w-full sm:w-auto disabled:cursor-not-allowed disabled:opacity-50">
          Add expense
        </button>
        <button type="button" onClick={onAddBill} disabled={!hasPayPeriod} className="button-secondary w-full sm:w-auto disabled:cursor-not-allowed disabled:opacity-50">
          One-time bill
        </button>
        <button type="button" onClick={onAddRepeatingBill} className="button-secondary w-full sm:w-auto">
          Add repeating bill
        </button>
        <button type="button" onClick={onAddSubscription} className="button-secondary w-full sm:w-auto">
          Add subscription
        </button>
      </div>

      {status ? <SuccessMessage>{status}</SuccessMessage> : null}

      {lines.length > 0 ? (
        <div className="grid gap-3 rounded-[1.2rem] border border-slate-800/80 bg-slate-950/55 p-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
            {MONEY_OUT_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onFilterChange(option.value)}
                aria-pressed={filter === option.value}
                className={`leftly-chip-button ${filter === option.value ? 'leftly-chip-button-active' : ''}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <Field label="Search money out">
            <input autoComplete="off" enterKeyHint="search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, category, note or account" />
          </Field>
        </div>
      ) : null}

      {lines.length === 0 ? (
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">Nothing coming out yet</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">
            {hasPayPeriod ? 'Add a bill or an expense, and subscriptions that renew this paycheck show up here too.' : 'Set up your paycheck to start your Money Out list.'}
          </p>
        </div>
      ) : groups.length === 0 ? (
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">Nothing matches</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">Try a different search or filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              onFilterChange('all')
            }}
            className="button-secondary mt-3 w-full sm:w-auto"
          >
            Show everything
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {groups.map((group) => (
            <section key={group.id} aria-label={group.label}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{group.label}</h3>
                <span className="text-xs font-semibold text-slate-400">{formatCurrency(group.total)}</span>
              </div>
              <div className="grid gap-2">{group.lines.map(renderLine)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
