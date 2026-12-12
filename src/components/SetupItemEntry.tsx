import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { BudgetCategory, PayCadence, RecurringFrequency } from '../types/budget'
import { SUBSCRIPTION_CYCLES, type SubscriptionCycle } from '../lib/subscriptions'
import { suggestedSetAside } from '../lib/setAside'
import {
  createEmptyRecurringDraft,
  createEmptySubscriptionDraft,
  isBlankRecurringDraft,
  isBlankSubscriptionDraft,
  validateRecurringDraft,
  validateSubscriptionDraft,
  type SetupItemType,
  type SetupItemsSummary,
  type SetupRecurringDraft,
  type SetupSubscriptionDraft,
} from '../lib/setupItems'
import { Field } from './ui'

const frequencyOptions: Array<{ value: RecurringFrequency; label: string }> = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'every-pay-period', label: 'Every paycheck (a share, like $525 of rent)' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'one-time', label: 'One time' },
]

const typeOptions: Array<{ value: SetupItemType; label: string; hint: string }> = [
  { value: 'bill', label: 'Bill', hint: 'Rent, phone, car payment' },
  { value: 'subscription', label: 'Subscription', hint: 'Netflix, gym, apps' },
  { value: 'other', label: 'Other', hint: 'Groceries, gas, savings' },
]

export type SetupEntryValue =
  | { type: 'bill' | 'other'; recurring: SetupRecurringDraft }
  | { type: 'subscription'; subscription: SetupSubscriptionDraft }

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}

/**
 * One item at a time while setting up the first paycheck (bills, subscriptions, other spending).
 * "Save & add another" saves and shows a fresh, empty form right away; "Save & finish" saves and goes to the
 * list. Editing a saved item uses the same form with Save changes / Cancel.
 */
export function SetupItemEntry({
  initial,
  cadence,
  categories,
  summary,
  lastSaved,
  onSave,
  onCancel,
  onRemove,
}: {
  /** A saved item to edit; leave out to add a new one. */
  initial?: SetupEntryValue
  cadence: PayCadence
  categories: BudgetCategory[]
  summary: SetupItemsSummary
  /** Name and amount of the item saved just before, shown briefly as a confirmation. */
  lastSaved?: { name: string; amount: number } | null
  onSave: (value: SetupEntryValue, next: 'another' | 'finish') => void
  onCancel: () => void
  onRemove?: () => void
}) {
  const isEditing = Boolean(initial)
  const [type, setType] = useState<SetupItemType>(initial?.type ?? 'bill')
  const [recurring, setRecurring] = useState<SetupRecurringDraft>(() =>
    initial && initial.type !== 'subscription' ? initial.recurring : createEmptyRecurringDraft('bill', categories),
  )
  const [subscription, setSubscription] = useState<SetupSubscriptionDraft>(() =>
    initial?.type === 'subscription' ? initial.subscription : createEmptySubscriptionDraft(),
  )
  const [showOptions, setShowOptions] = useState(() => Boolean(initial?.type === 'bill' && (initial.recurring.setAsideEnabled || initial.recurring.amountVaries)))
  const [error, setError] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Each fresh form starts at the top with the cursor in Name, so the next item can be typed right away.
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    if (!isEditing) nameRef.current?.focus({ preventScroll: true })
  }, [isEditing])

  function chooseType(next: SetupItemType) {
    if (next === type) return
    // Keep what was typed when switching between Bill, Subscription and Other.
    const name = type === 'subscription' ? subscription.name : recurring.name
    const amount = type === 'subscription' ? subscription.amount : recurring.amount
    // The item keeps its id when its type changes, so saving an edited item moves it instead of copying it.
    const id = type === 'subscription' ? subscription.id : recurring.id
    if (next === 'subscription') {
      setSubscription((current) => ({ ...current, id, name, amount }))
    } else {
      const kind = next === 'bill' ? 'bill' : 'planned-expense'
      setRecurring((current) =>
        current.kind === kind ? { ...current, id, name, amount } : { ...createEmptyRecurringDraft(kind, categories), id, name, amount },
      )
    }
    setType(next)
    setError('')
  }

  function updateRecurring(updates: Partial<SetupRecurringDraft>) {
    setRecurring((current) => ({ ...current, ...updates }))
  }

  function save(next: 'another' | 'finish') {
    const value: SetupEntryValue = type === 'subscription' ? { type, subscription } : { type, recurring }
    const blank = type === 'subscription' ? isBlankSubscriptionDraft(subscription) : isBlankRecurringDraft(recurring)
    if (blank && next === 'finish' && !isEditing) {
      // Nothing typed: finishing just goes back to the list without saving an empty item.
      onCancel()
      return
    }
    const result = type === 'subscription' ? validateSubscriptionDraft(subscription) : validateRecurringDraft(recurring)
    if (result.kind === 'blank') {
      setError(type === 'subscription' ? 'Enter a subscription name and amount.' : 'Enter a name and amount.')
      nameRef.current?.focus()
      return
    }
    if (result.kind === 'partial') {
      setError(result.error)
      return
    }
    setError('')
    onSave(value, next)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(isEditing ? 'finish' : 'another')
  }

  const name = type === 'subscription' ? subscription.name : recurring.name
  const amount = type === 'subscription' ? subscription.amount : recurring.amount
  const noun = type === 'bill' ? 'bill' : type === 'subscription' ? 'subscription' : 'expense'
  const suggestion = type === 'bill' ? suggestedSetAside(Number(recurring.amount), recurring.frequency, cadence) : null

  return (
    <form className="leftly-setup-entry grid gap-4" onSubmit={handleSubmit} noValidate aria-label={isEditing ? `Edit ${noun}` : `Add ${noun}`}>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onCancel} className="leftly-text-action -ml-2" aria-label="Back to your list">
          ← {isEditing ? 'Back' : summary.count > 0 ? 'Your list' : 'Back'}
        </button>
        <p className="text-right text-xs font-semibold text-slate-400" aria-live="polite" data-testid="setup-items-summary">
          {summary.count} added · {formatCurrency(summary.total)}
        </p>
      </div>

      {lastSaved && !isEditing ? (
        <p className="leftly-setup-saved" role="status">
          Saved {lastSaved.name} · {formatCurrency(lastSaved.amount)}
        </p>
      ) : null}

      <div className="leftly-panel-section">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="What is it?">
          {typeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={type === option.value}
              onClick={() => chooseType(option.value)}
              className={`leftly-chip-button min-w-0 justify-center whitespace-nowrap px-1.5 text-[13px] ${type === option.value ? 'leftly-chip-button-active' : ''}`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="leftly-panel-copy">{typeOptions.find((option) => option.value === type)?.hint}</p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name">
            <input
              ref={nameRef}
              value={name}
              onChange={(event) =>
                type === 'subscription' ? setSubscription((current) => ({ ...current, name: event.target.value })) : updateRecurring({ name: event.target.value })
              }
              placeholder={type === 'bill' ? 'Rent' : type === 'subscription' ? 'Netflix' : 'Groceries'}
              autoComplete="off"
              enterKeyHint="next"
            />
          </Field>
          <Field label={type === 'bill' ? (recurring.amountVaries ? 'Usual bill amount' : 'Full bill amount') : 'Amount'}>
            <input autoComplete="off" enterKeyHint="done"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) =>
                type === 'subscription'
                  ? setSubscription((current) => ({ ...current, amount: event.target.value }))
                  : updateRecurring({ amount: event.target.value })
              }
              placeholder={type === 'bill' ? '1200' : type === 'subscription' ? '15.49' : '200'}
            />
          </Field>

          {type === 'subscription' ? (
            <>
              <Field label="Renews">
                <select
                  value={subscription.cycle}
                  onChange={(event) => setSubscription((current) => ({ ...current, cycle: event.target.value as SubscriptionCycle }))}
                >
                  {SUBSCRIPTION_CYCLES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Next renewal">
                <input type="date" value={subscription.renewsOn} onChange={(event) => setSubscription((current) => ({ ...current, renewsOn: event.target.value }))} />
              </Field>
            </>
          ) : (
            <>
              <Field label="How often">
                <select value={recurring.frequency} onChange={(event) => updateRecurring({ frequency: event.target.value as RecurringFrequency })}>
                  {frequencyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              {recurring.frequency === 'monthly' ? (
                <Field label="Due day of the month">
                  <input autoComplete="off" enterKeyHint="done"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="31"
                    value={recurring.monthlyDueDay}
                    onChange={(event) => updateRecurring({ monthlyDueDay: event.target.value })}
                    placeholder="1"
                  />
                </Field>
              ) : (
                <Field label={recurring.frequency === 'one-time' ? 'Date' : recurring.frequency === 'every-pay-period' ? 'Starting' : 'Next date'}>
                  <input type="date" value={recurring.anchorDate} onChange={(event) => updateRecurring({ anchorDate: event.target.value })} />
                </Field>
              )}
              <Field label="Category">
                <select value={recurring.category} onChange={(event) => updateRecurring({ category: event.target.value })}>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </div>

        {type === 'bill' ? (
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => setShowOptions((current) => !current)}
              aria-expanded={showOptions}
              className="leftly-text-action justify-self-start -ml-2"
            >
              {showOptions ? 'Hide options' : 'More options: save up for it, amount changes'}
            </button>
            {showOptions ? (
              <div className="grid gap-3 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-3">
                <label className="flex items-start gap-3 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={recurring.setAsideEnabled}
                    onChange={(event) =>
                      updateRecurring({
                        setAsideEnabled: event.target.checked,
                        setAsideAmount: event.target.checked && !recurring.setAsideAmount && suggestion ? suggestion.toFixed(2) : recurring.setAsideAmount,
                      })
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
                  />
                  <span>
                    <span className="block font-semibold">Save up for this bill each paycheck</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-400">
                      Enter the full bill above (for example $1,050 rent). Leftly sets part of it aside from every paycheck and pays the bill from it when it is due.
                    </span>
                  </span>
                </label>
                {recurring.setAsideEnabled ? (
                  <>
                    <Field label="Set aside from each paycheck">
                      <input autoComplete="off" enterKeyHint="done"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={recurring.setAsideAmount}
                        onChange={(event) => updateRecurring({ setAsideAmount: event.target.value })}
                        placeholder={suggestion ? suggestion.toFixed(2) : '525'}
                      />
                    </Field>
                    {suggestion ? (
                      <p className="text-sm leading-6 text-slate-400">
                        To cover {formatCurrency(Number(recurring.amount))} on a {cadence} paycheck, set aside about{' '}
                        <button
                          type="button"
                          className="font-semibold text-cyan-300 underline underline-offset-2"
                          onClick={() => updateRecurring({ setAsideAmount: suggestion.toFixed(2) })}
                        >
                          {formatCurrency(suggestion)}
                        </button>{' '}
                        each paycheck.
                      </p>
                    ) : null}
                  </>
                ) : null}
                <label className="flex items-start gap-3 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={recurring.amountVaries}
                    onChange={(event) => updateRecurring({ amountVaries: event.target.checked })}
                    className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
                  />
                  <span>
                    <span className="block font-semibold">Amount changes each time</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-400">
                      For power or water: Leftly uses an estimate and asks for the real amount when you mark it paid.
                    </span>
                  </span>
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="leftly-banner-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
        <div className="leftly-action-grid">
          {isEditing ? (
            <>
              <button type="submit" className="button-primary w-full sm:w-auto">
                Save changes
              </button>
              <button type="button" onClick={onCancel} className="button-secondary w-full sm:w-auto">
                Cancel
              </button>
              {onRemove ? (
                <button type="button" onClick={onRemove} className="leftly-text-action justify-self-center text-rose-300">
                  Remove this {noun}
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button type="submit" className="button-primary w-full sm:w-auto">
                + Save &amp; add another
              </button>
              <button type="button" onClick={() => save('finish')} className="button-secondary w-full sm:w-auto">
                Save &amp; finish
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  )
}
