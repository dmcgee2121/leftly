import { useState, type FormEvent } from 'react'
import { localToday } from '../lib/accounts'
import { formatDateLabel } from '../lib/dateLabels'
import {
  applyContribution,
  goalPace,
  goalProgress,
  goalRemaining,
  isGoalReached,
  parseGoalAmount,
  summarizeGoals,
  type SavingsGoal,
} from '../lib/goals'
import type { PayCadence } from '../types/budget'
import { AppOverlay } from './AppOverlay'
import { Field, HeroCard, IconTile } from './ui'
import { icons } from './iconSet'

type Draft = { name: string; target: string; saved: string; targetDate: string }
const EMPTY_DRAFT: Draft = { name: '', target: '', saved: '', targetDate: '' }

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-800/90" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
      <div className="leftly-progress-fill leftly-progress-emerald" style={{ width: `${percent}%` }} />
    </div>
  )
}

function paceText(goal: SavingsGoal, cadence: PayCadence | null, formatCurrency: (value: number) => string, today: string) {
  const pace = goalPace(goal, cadence, today)
  if (pace.status === 'reached') return 'Goal reached'
  if (pace.status === 'no-date') return `${formatCurrency(goalRemaining(goal))} to go`
  if (pace.status === 'past-due') return `${formatCurrency(goalRemaining(goal))} to go · the date has passed`
  const by = goal.targetDate ? ` to finish by ${formatDateLabel(goal.targetDate)}` : ''
  if (pace.perPaycheck !== undefined) return `About ${formatCurrency(pace.perPaycheck)} each paycheck${by}`
  return `About ${formatCurrency(pace.perMonth ?? 0)} a month${by}`
}

export function GoalsSection({
  goals,
  cadence,
  formatCurrency,
  onAdd,
  onUpdate,
  onDelete,
}: {
  goals: SavingsGoal[]
  cadence: PayCadence | null
  formatCurrency: (value: number) => string
  onAdd: (goal: SavingsGoal) => void
  onUpdate: (goal: SavingsGoal) => void
  onDelete: (goal: SavingsGoal) => void
}) {
  const today = localToday()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [error, setError] = useState('')
  const [moneyGoalId, setMoneyGoalId] = useState<string | null>(null)
  const [moneyAmount, setMoneyAmount] = useState('')
  const [moneyError, setMoneyError] = useState('')

  const summary = summarizeGoals(goals)
  const editing = editingId ? goals.find((goal) => goal.id === editingId) ?? null : null
  const moneyGoal = moneyGoalId ? goals.find((goal) => goal.id === moneyGoalId) ?? null : null

  function openNew() {
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
    setError('')
    setIsFormOpen(true)
  }

  function openEdit(goal: SavingsGoal) {
    setEditingId(goal.id)
    setDraft({ name: goal.name, target: goal.target.toFixed(2), saved: goal.saved.toFixed(2), targetDate: goal.targetDate ?? '' })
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
      setError('Give the goal a name, like "Emergency fund".')
      return
    }
    const target = parseGoalAmount(draft.target)
    if (target === null) {
      setError('Enter the amount you want to reach as a number above zero, like 1000.')
      return
    }
    const saved = draft.saved.trim() === '' ? 0 : parseGoalAmount(draft.saved, { allowZero: true })
    if (saved === null) {
      setError('Enter what you have saved so far as a number, like 250. Leave it empty for zero.')
      return
    }
    const targetDate = draft.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(draft.targetDate) ? draft.targetDate : undefined
    if (editing) {
      onUpdate({ ...editing, name, target, saved, targetDate })
    } else {
      onAdd({ id: crypto.randomUUID(), name, target, saved, targetDate, createdAt: new Date().toISOString() })
    }
    closeForm()
  }

  function openMoney(goal: SavingsGoal) {
    setMoneyGoalId(goal.id)
    setMoneyAmount('')
    setMoneyError('')
  }

  function closeMoney() {
    setMoneyGoalId(null)
    setMoneyAmount('')
    setMoneyError('')
  }

  function submitMoney(direction: 1 | -1) {
    if (!moneyGoal) return
    const amount = parseGoalAmount(moneyAmount)
    if (amount === null) {
      setMoneyError('Enter an amount above zero, like 50.')
      return
    }
    onUpdate(applyContribution(moneyGoal, direction * amount))
    closeMoney()
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {summary.count > 0 ? (
        <HeroCard
          label="Saved toward goals"
          value={formatCurrency(summary.saved)}
          caption={`of ${formatCurrency(summary.target)} across ${summary.count} ${summary.count === 1 ? 'goal' : 'goals'}${summary.reachedCount > 0 ? ` · ${summary.reachedCount} reached` : ''}`}
        >
          <div className="relative z-10 mt-3">
            <ProgressBar percent={summary.percent} label="Overall savings progress" />
          </div>
        </HeroCard>
      ) : null}

      <section className="leftly-glass p-4" aria-label="Your savings goals">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white">Your goals</h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              Track what you are saving for. You add the money yourself when you set it aside. It does not move money or change your budget.
            </p>
          </div>
          <button type="button" onClick={openNew} className="leftly-pill shrink-0" aria-label="Add goal">
            <span aria-hidden="true">+</span> Add
          </button>
        </div>
        {goals.length === 0 ? (
          <div className="leftly-empty mt-4">
            <p className="text-sm font-medium text-white">No goals yet</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">Add an emergency fund, a trip or a big purchase and watch it fill up.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {goals.map((goal) => (
              <li key={goal.id} className="grid gap-2.5 rounded-2xl border border-cyan-400/10 bg-slate-950/40 p-3.5">
                <div className="flex items-start gap-3">
                  <IconTile>{icons.piggy}</IconTile>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-white">{goal.name}</p>
                    <p className="text-xs text-slate-400">{formatCurrency(goal.saved)} of {formatCurrency(goal.target)}</p>
                  </div>
                  <button type="button" onClick={() => openEdit(goal)} className="leftly-overview-inline-button shrink-0" aria-label={`Edit goal ${goal.name}`}>
                    Edit
                  </button>
                </div>
                <ProgressBar percent={goalProgress(goal)} label={`${goal.name} progress`} />
                <p className={`text-xs ${isGoalReached(goal) ? 'font-semibold text-emerald-300' : 'text-slate-400'}`}>{paceText(goal, cadence, formatCurrency, today)}</p>
                <button type="button" onClick={() => openMoney(goal)} className="button-secondary w-full" aria-label={`Add or take out money for ${goal.name}`}>
                  Add or take out money
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AppOverlay
        id="leftly-goal-overlay"
        isOpen={isFormOpen}
        title={editing ? 'Edit goal' : 'Add goal'}
        description="What you are saving for and how much."
        desktopPresentation="dialog"
        closeLabel="Close goal"
        onClose={closeForm}
      >
        <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
          <Field label="Goal name">
            <input type="text" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Emergency fund" autoComplete="off" maxLength={60} />
          </Field>
          <Field label="Amount to reach">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.target} onChange={(event) => setDraft((current) => ({ ...current, target: event.target.value }))} placeholder="1000.00" autoComplete="off" />
          </Field>
          <Field label="Saved so far">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.saved} onChange={(event) => setDraft((current) => ({ ...current, saved: event.target.value }))} placeholder="0.00" autoComplete="off" />
          </Field>
          <Field label="Finish by (optional)">
            <input type="date" value={draft.targetDate} onChange={(event) => setDraft((current) => ({ ...current, targetDate: event.target.value }))} />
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
              Delete goal
            </button>
          ) : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={closeForm} className="button-secondary w-full sm:w-auto">Cancel</button>
              <button type="submit" className="button-primary w-full sm:w-auto">{editing ? 'Save' : 'Add goal'}</button>
            </div>
          </div>
        </form>
      </AppOverlay>

      <AppOverlay
        id="leftly-goal-money-overlay"
        isOpen={moneyGoal !== null}
        title={moneyGoal ? moneyGoal.name : 'Goal'}
        description="Record money you set aside for this goal, or took back out."
        desktopPresentation="dialog"
        closeLabel="Close"
        onClose={closeMoney}
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            submitMoney(1)
          }}
          noValidate
        >
          <Field label="Amount">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={moneyAmount} onChange={(event) => setMoneyAmount(event.target.value)} placeholder="50.00" autoComplete="off" />
          </Field>
          {moneyError ? <p className="leftly-banner-danger" role="alert">{moneyError}</p> : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={() => submitMoney(-1)} className="button-secondary w-full sm:w-auto">Take out</button>
              <button type="submit" className="button-primary w-full sm:w-auto">Add money</button>
            </div>
          </div>
        </form>
      </AppOverlay>
    </div>
  )
}
