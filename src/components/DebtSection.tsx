import { useState, type FormEvent } from 'react'
import {
  PAYOFF_STRATEGIES,
  formatDuration,
  parseApr,
  parseDebtAmount,
  payoffMonthLabel,
  simulatePayoff,
  summarizeDebts,
  type Debt,
  type PayoffStrategy,
} from '../lib/debt'
import { AppOverlay } from './AppOverlay'
import { Field, HeroCard, IconTile } from './ui'
import { icons } from './iconSet'

type Draft = { name: string; balance: string; apr: string; minPayment: string }
const EMPTY_DRAFT: Draft = { name: '', balance: '', apr: '', minPayment: '' }

export function DebtSection({
  debts,
  cardBalances,
  formatCurrency,
  onAdd,
  onUpdate,
  onDelete,
}: {
  debts: Debt[]
  /** Credit card accounts not yet in the planner, offered as a shortcut. */
  cardBalances: Array<{ id: string; name: string; balance: number }>
  formatCurrency: (value: number) => string
  onAdd: (debt: Debt) => void
  onUpdate: (debt: Debt) => void
  onDelete: (debt: Debt) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState('')
  const [strategy, setStrategy] = useState<PayoffStrategy>('avalanche')
  const [extraText, setExtraText] = useState('')

  const summary = summarizeDebts(debts)
  const editing = editingId ? debts.find((debt) => debt.id === editingId) ?? null : null
  const extra = extraText.trim() === '' ? 0 : parseDebtAmount(extraText, { allowZero: true })
  const plan = debts.length > 0 && extra !== null ? simulatePayoff(debts, strategy, extra) : null
  const minimumOnly = debts.length > 0 ? simulatePayoff(debts, strategy, 0, { rollover: false }) : null
  const interestSaved = plan && minimumOnly && plan.feasible && minimumOnly.feasible ? Math.max(0, minimumOnly.totalInterest - plan.totalInterest) : 0

  function openNew(preset?: Partial<Draft>) {
    setEditingId(null)
    setDraft({ ...EMPTY_DRAFT, ...preset })
    setError('')
    setIsFormOpen(true)
  }

  function openEdit(debt: Debt) {
    setEditingId(debt.id)
    setDraft({ name: debt.name, balance: debt.balance.toFixed(2), apr: String(debt.apr), minPayment: debt.minPayment.toFixed(2) })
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
      setError('Give the debt a name, like "Visa card".')
      return
    }
    const balance = parseDebtAmount(draft.balance)
    if (balance === null) {
      setError('Enter what you owe as a number above zero, like 2400.')
      return
    }
    const apr = draft.apr.trim() === '' ? 0 : parseApr(draft.apr)
    if (apr === null) {
      setError('Enter the yearly interest rate as a percent from 0 to 100, like 22.99. It is on your statement.')
      return
    }
    const minPayment = parseDebtAmount(draft.minPayment)
    if (minPayment === null) {
      setError('Enter the minimum monthly payment as a number above zero, like 55.')
      return
    }
    if (editing) {
      onUpdate({ ...editing, name, balance, apr, minPayment })
    } else {
      onAdd({ id: crypto.randomUUID(), name, balance, apr, minPayment, createdAt: new Date().toISOString() })
    }
    closeForm()
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {summary.count > 0 ? (
        <HeroCard
          label="Total debt"
          value={formatCurrency(summary.balance)}
          caption={`${formatCurrency(summary.minPayments)} a month in minimum payments across ${summary.count} ${summary.count === 1 ? 'debt' : 'debts'}`}
        />
      ) : null}

      <section className="leftly-glass p-4" aria-label="Your debts">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white">Your debts</h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Add each card or loan with its balance, interest rate and minimum payment. This is a plan on paper. It does not make payments or change your budget.
            </p>
          </div>
          <button type="button" onClick={() => openNew()} className="leftly-pill shrink-0" aria-label="Add debt">
            <span aria-hidden="true">+</span> Add
          </button>
        </div>
        {debts.length === 0 ? (
          <div className="leftly-empty mt-4">
            <p className="text-sm font-medium text-white">No debts added</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">Add a credit card or loan to see when you could be debt free.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-2.5">
            {debts.map((debt) => (
              <li key={debt.id}>
                <button
                  type="button"
                  onClick={() => openEdit(debt)}
                  aria-label={`Edit debt ${debt.name}`}
                  className="flex w-full items-center gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 p-3 text-left"
                >
                  <IconTile>{icons.card}</IconTile>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold text-white">{debt.name}</span>
                    <span className="block text-xs text-slate-400">{debt.apr}% APR · {formatCurrency(debt.minPayment)} minimum</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(debt.balance)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {cardBalances.length > 0 ? (
          <div className="mt-4 grid gap-2">
            <p className="text-xs leading-5 text-slate-400">Credit cards from your Accounts you can add:</p>
            {cardBalances.map((card) => (
              <button
                key={card.id}
                type="button"
                className="button-secondary w-full"
                onClick={() => openNew({ name: card.name, balance: card.balance.toFixed(2) })}
                aria-label={`Add ${card.name} to debts`}
              >
                Add {card.name} ({formatCurrency(card.balance)})
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {debts.length > 0 ? (
        <section className="leftly-glass grid gap-3 p-4" aria-label="Payoff plan">
          <h3 className="text-base font-semibold text-white">Payoff plan</h3>
          <div role="group" aria-label="Payoff order" className="grid gap-2">
            {PAYOFF_STRATEGIES.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={strategy === option.value}
                onClick={() => setStrategy(option.value)}
                className={`rounded-2xl border p-3 text-left transition ${
                  strategy === option.value ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-cyan-400/10 bg-slate-950/40'
                }`}
              >
                <span className="block text-sm font-semibold text-white">{option.label}</span>
                <span className="block text-xs text-slate-400">{option.helper}</span>
              </button>
            ))}
          </div>
          <Field label="Extra you can pay each month (optional)">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={extraText} onChange={(event) => setExtraText(event.target.value)} placeholder="0.00" autoComplete="off" />
          </Field>
          {extra === null ? <p className="leftly-banner-danger" role="alert">Enter the extra amount as a number, like 100, or leave it empty.</p> : null}

          {plan ? (
            plan.feasible ? (
              <div className="grid gap-3" aria-label="Payoff result">
                <HeroCard
                  label="Debt free in"
                  value={formatDuration(plan.months)}
                  caption={`Around ${payoffMonthLabel(plan.months)} · about ${formatCurrency(plan.totalInterest)} in interest`}
                >
                  {interestSaved > 0 ? <p className="relative z-10 mt-3 text-sm text-cyan-50">Saves about {formatCurrency(interestSaved)} in interest compared with minimums only.</p> : null}
                </HeroCard>
                <ol className="grid gap-2" aria-label="Payoff order">
                  {plan.order.map((step, index) => (
                    <li key={step.id} className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 px-3 py-2.5">
                      <span className="min-w-0 break-words text-sm text-white">{index + 1}. {step.name}</span>
                      <span className="shrink-0 text-xs text-slate-400">paid off {payoffMonthLabel(step.month)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="leftly-banner-warning" role="status">
                With these payments the interest grows as fast as you pay, so the debts would not be cleared in 50 years. Raising the extra payment or the minimums would change that.
              </p>
            )
          ) : null}
          <p className="text-xs leading-5 text-slate-400">An estimate: it adds interest once a month at your rate divided by 12 and assumes no new charges. Your lender&apos;s numbers can differ a little.</p>
        </section>
      ) : null}

      <AppOverlay
        id="leftly-debt-overlay"
        isOpen={isFormOpen}
        title={editing ? 'Edit debt' : 'Add debt'}
        description="Find these on your latest statement."
        desktopPresentation="dialog"
        closeLabel="Close debt"
        onClose={closeForm}
      >
        <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
          <Field label="Name">
            <input type="text" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Visa card" autoComplete="off" maxLength={60} />
          </Field>
          <Field label="Balance you owe">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.balance} onChange={(event) => setDraft((current) => ({ ...current, balance: event.target.value }))} placeholder="2400.00" autoComplete="off" />
          </Field>
          <Field label="Interest rate (APR %)">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.apr} onChange={(event) => setDraft((current) => ({ ...current, apr: event.target.value }))} placeholder="22.99" autoComplete="off" />
          </Field>
          <Field label="Minimum monthly payment">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.minPayment} onChange={(event) => setDraft((current) => ({ ...current, minPayment: event.target.value }))} placeholder="55.00" autoComplete="off" />
          </Field>
          {error ? <p className="leftly-banner-danger" role="alert">{error}</p> : null}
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
              Delete debt
            </button>
          ) : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={closeForm} className="button-secondary w-full sm:w-auto">Cancel</button>
              <button type="submit" className="button-primary w-full sm:w-auto">{editing ? 'Save' : 'Add debt'}</button>
            </div>
          </div>
        </form>
      </AppOverlay>
    </div>
  )
}
