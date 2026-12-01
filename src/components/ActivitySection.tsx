import { useMemo, useState } from 'react'
import { buildActivityEntries, filterActivity, groupActivityByDay, type ActivityAccountFilter } from '../lib/activityFeed'
import { formatDateLabel } from '../lib/dateLabels'
import { useLocalToday } from '../hooks/useLocalToday'
import type { Account, Bill, Expense } from '../types/budget'
import { ItemRow } from './ItemRow'
import { Field } from './ui'

export function ActivitySection({
  bills,
  expenses,
  accounts,
  hasPayPeriod,
  formatCurrency,
  onEditBill,
  onEditExpense,
  onAddExpense,
}: {
  bills: Bill[]
  expenses: Expense[]
  accounts: Account[]
  hasPayPeriod: boolean
  formatCurrency: (value: number) => string
  onEditBill: (bill: Bill) => void
  onEditExpense: (expense: Expense) => void
  onAddExpense: () => void
}) {
  const today = useLocalToday()
  const [query, setQuery] = useState('')
  const [accountFilter, setAccountFilter] = useState<ActivityAccountFilter>('all')

  const allEntries = useMemo(() => buildActivityEntries(bills, expenses, today), [bills, expenses, today])
  const visible = useMemo(() => filterActivity(allEntries, accounts, { query, account: accountFilter }), [allEntries, accounts, query, accountFilter])
  const days = useMemo(() => groupActivityByDay(visible), [visible])
  const accountNames = useMemo(() => new Map(accounts.map((account) => [account.id, account.name])), [accounts])
  const visibleTotal = Math.round(visible.reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100
  const isFiltered = query.trim() !== '' || accountFilter !== 'all'
  // A filter pointing at an account that was deleted falls back to All.
  const activeFilter = accountFilter === 'all' || accountFilter === 'none' || accountNames.has(accountFilter) ? accountFilter : 'all'

  const filterOptions: Array<{ value: ActivityAccountFilter; label: string }> = [
    { value: 'all', label: 'All' },
    ...accounts.map((account) => ({ value: account.id, label: account.name })),
    ...(accounts.length > 0 ? [{ value: 'none', label: 'No account' }] : []),
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm leading-6 text-slate-400">Everything you spent this pay period, newest first. Paid bills show on the day you paid them; set-asides and future planned spending don't show until they're real.</p>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">{isFiltered ? 'Shown' : 'Spent'}</p>
          <p className="mt-1 text-lg font-semibold text-white">{formatCurrency(visibleTotal)}</p>
        </div>
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Entries</p>
          <p className="mt-1 text-lg font-semibold text-white">
            {visible.length}
            {isFiltered ? <span className="text-sm font-medium text-slate-400"> of {allEntries.length}</span> : null}
          </p>
        </div>
      </div>

      <button type="button" onClick={onAddExpense} disabled={!hasPayPeriod} className="button-primary w-full sm:w-auto sm:justify-self-start disabled:cursor-not-allowed disabled:opacity-50">
        Add expense
      </button>

      {allEntries.length > 0 ? (
        <div className="grid gap-3 rounded-[1.2rem] border border-slate-800/80 bg-slate-950/55 p-3">
          <Field label="Search activity">
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, note, category or account" />
          </Field>
          {filterOptions.length > 1 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by account">
              {filterOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setAccountFilter(option.value)}
                  aria-pressed={activeFilter === option.value}
                  className={`leftly-chip-button ${activeFilter === option.value ? 'leftly-chip-button-active' : ''}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {allEntries.length === 0 ? (
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">No spending yet this pay period</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">Expenses you add and bills you mark paid show up here.</p>
        </div>
      ) : days.length === 0 ? (
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">Nothing matches</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">Try a different search or account.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setAccountFilter('all')
            }}
            className="button-secondary mt-3 w-full sm:w-auto"
          >
            Show everything
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {days.map((day) => (
            <section key={day.date} aria-label={formatDateLabel(day.date)}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{formatDateLabel(day.date)}</h3>
                <span className="text-xs font-semibold text-slate-400">{formatCurrency(day.total)}</span>
              </div>
              <div className="grid gap-2">
                {day.entries.map((entry) => {
                  const accountName = entry.item.accountId ? accountNames.get(entry.item.accountId) : undefined
                  const parts = [entry.kind === 'bill' ? 'Bill' : null, entry.item.category, accountName, entry.item.notes].filter(Boolean)
                  return entry.kind === 'bill' ? (
                    <ItemRow
                      key={`bill:${entry.item.id}`}
                      title={entry.item.name}
                      subtitle={parts.join(' · ')}
                      amount={formatCurrency(entry.amount)}
                      onOpen={() => onEditBill(entry.item)}
                      openLabel={`Edit bill ${entry.item.name}`}
                    />
                  ) : (
                    <ItemRow
                      key={`expense:${entry.item.id}`}
                      title={entry.item.name}
                      subtitle={parts.join(' · ')}
                      amount={formatCurrency(entry.amount)}
                      onOpen={() => onEditExpense(entry.item)}
                      openLabel={`Edit expense ${entry.item.name}`}
                    />
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
