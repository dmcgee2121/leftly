import { useState, type FormEvent } from 'react'
import { localToday } from '../lib/accounts'
import { formatDateLabel } from '../lib/dateLabels'
import {
  SUBSCRIPTION_CYCLES,
  daysUntil,
  nextRenewal,
  parseSubscriptionAmount,
  summarizeSubscriptions,
  type Subscription,
  type SubscriptionCandidate,
  type SubscriptionCycle,
} from '../lib/subscriptions'
import { AppOverlay } from './AppOverlay'
import { ItemRow } from './ItemRow'
import { Field, HeroCard, IconTile } from './ui'
import { icons } from './iconSet'

type Draft = { name: string; amount: string; cycle: SubscriptionCycle; renewsOn: string; active: boolean }

function cycleLabel(cycle: SubscriptionCycle) {
  return SUBSCRIPTION_CYCLES.find((option) => option.value === cycle)?.label ?? 'Monthly'
}

function renewalText(subscription: Subscription, today: string) {
  const next = nextRenewal(subscription, today)
  if (!next) return 'Check the renewal date'
  const days = daysUntil(next, today)
  if (days === 0) return 'Renews today'
  if (days === 1) return 'Renews tomorrow'
  return `Renews ${formatDateLabel(next)}`
}

export function SubscriptionsSection({
  subscriptions,
  candidates,
  formatCurrency,
  onAdd,
  onUpdate,
  onDelete,
  onOpenBillPlan,
  newItemRequest = 0,
  onFormClosed,
}: {
  subscriptions: Subscription[]
  candidates: SubscriptionCandidate[]
  formatCurrency: (value: number) => string
  onAdd: (subscription: Subscription) => void
  onUpdate: (subscription: Subscription) => void
  onDelete: (subscription: Subscription) => void
  onOpenBillPlan: () => void
  /** Money Out asked for a blank add form (a number that goes up with each request, 0 for none). */
  newItemRequest?: number
  /** The add form was opened from Money Out and has now been closed or saved. */
  onFormClosed?: () => void
}) {
  const today = localToday()
  const emptyDraft: Draft = { name: '', amount: '', cycle: 'monthly', renewsOn: today, active: true }
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [handledNewRequest, setHandledNewRequest] = useState(0)
  const [cameFromMoneyOut, setCameFromMoneyOut] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [error, setError] = useState('')
  // The renewal date shown when editing. If the person leaves it alone, the saved anchor date is kept
  // so a month-end renewal (31st) is not shifted by a pause or a price change.
  const [shownRenewal, setShownRenewal] = useState('')

  // Opened from Money Out's "Add subscription": show the blank add form right away (once per request).
  if (newItemRequest && newItemRequest !== handledNewRequest) {
    setHandledNewRequest(newItemRequest)
    openNew()
    setCameFromMoneyOut(true)
  }

  const summary = summarizeSubscriptions(subscriptions, today)
  const sorted = [...subscriptions].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1
    return (nextRenewal(a, today) ?? '9999').localeCompare(nextRenewal(b, today) ?? '9999') || a.name.localeCompare(b.name)
  })
  const editing = editingId ? subscriptions.find((item) => item.id === editingId) ?? null : null

  function openNew(preset?: Partial<Draft>) {
    setEditingId(null)
    setDraft({ ...emptyDraft, ...preset })
    setShownRenewal('')
    setError('')
    setIsFormOpen(true)
  }

  function openEdit(subscription: Subscription) {
    const shown = nextRenewal(subscription, today) ?? subscription.renewsOn
    setEditingId(subscription.id)
    setShownRenewal(shown)
    setDraft({
      name: subscription.name,
      amount: subscription.amount.toFixed(2),
      cycle: subscription.cycle,
      renewsOn: shown,
      active: subscription.active,
    })
    setError('')
    setIsFormOpen(true)
  }

  function closeForm() {
    if (cameFromMoneyOut) {
      setCameFromMoneyOut(false)
      onFormClosed?.()
    }
    setIsFormOpen(false)
    setEditingId(null)
    setError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) {
      setError('Give the subscription a name, like "Netflix".')
      return
    }
    const amount = parseSubscriptionAmount(draft.amount)
    if (amount === null) {
      setError('Enter the price as a number above zero, like 15.99.')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.renewsOn)) {
      setError('Choose the next renewal date.')
      return
    }
    if (editing) {
      const renewalUnchanged = draft.renewsOn === shownRenewal && draft.cycle === editing.cycle
      onUpdate({ ...editing, name, amount, cycle: draft.cycle, renewsOn: renewalUnchanged ? editing.renewsOn : draft.renewsOn, active: draft.active })
    } else {
      onAdd({ id: crypto.randomUUID(), name, amount, cycle: draft.cycle, renewsOn: draft.renewsOn, active: true, createdAt: new Date().toISOString() })
    }
    closeForm()
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {summary.activeCount > 0 ? (
        <HeroCard
          label="Subscriptions cost"
          value={`${formatCurrency(summary.monthly)}/mo`}
          caption={`${formatCurrency(summary.yearly)} a year across ${summary.activeCount} active ${summary.activeCount === 1 ? 'subscription' : 'subscriptions'}`}
        >
          {summary.renewingSoon.length > 0 ? (
            <p className="relative z-10 mt-3 text-sm text-cyan-50">
              Renewing this week: {summary.renewingSoon.map(({ item }) => item.name).join(', ')}
            </p>
          ) : null}
        </HeroCard>
      ) : null}

      <section className="leftly-glass p-4" aria-label="Your subscriptions">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white">Your subscriptions</h3>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              What you pay for that renews. A renewal that falls in your current pay period comes out of Money left over automatically, like a bill. If you also entered it as a bill or expense, it is only counted once.
            </p>
          </div>
          <button type="button" onClick={() => openNew()} className="leftly-pill shrink-0" aria-label="Add subscription">
            <span aria-hidden="true">+</span> Add
          </button>
        </div>
        {sorted.length === 0 ? (
          <div className="leftly-empty mt-4">
            <p className="text-sm font-medium text-white">No subscriptions yet</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">Add Netflix, Spotify, your gym and the rest to see what they cost each month and each year.</p>
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5">
            {sorted.map((subscription) => (
              <ItemRow
                key={subscription.id}
                icon={icons.calendar}
                title={subscription.name}
                subtitle={subscription.active ? `${renewalText(subscription, today)} · ${cycleLabel(subscription.cycle)}` : `Paused · ${cycleLabel(subscription.cycle)}`}
                amount={formatCurrency(subscription.amount)}
                status={subscription.active ? undefined : 'Paused'}
                statusTone="muted"
                onOpen={() => openEdit(subscription)}
                openLabel={`Edit subscription ${subscription.name}`}
              />
            ))}
          </div>
        )}
      </section>

      {candidates.length > 0 ? (
        <section className="leftly-glass p-4" aria-label="Possible subscriptions">
          <div className="flex items-start gap-3">
            <IconTile>{icons.bolt}</IconTile>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-white">Possible subscriptions</h3>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                Leftly noticed these charges repeating on a steady schedule in spending you entered. Tap Add to track one.
              </p>
            </div>
          </div>
          <div className="mt-3 grid gap-2.5">
            {candidates.map((candidate) => (
              <div key={candidate.key} className="flex items-center gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-white">{candidate.name}</p>
                  <p className="text-xs text-slate-400">{formatCurrency(candidate.amount)} · {cycleLabel(candidate.cycle)}</p>
                </div>
                <button
                  type="button"
                  className="leftly-pill shrink-0"
                  aria-label={`Add ${candidate.name} as a subscription`}
                  onClick={() => openNew({ name: candidate.name, amount: candidate.amount.toFixed(2), cycle: candidate.cycle, renewsOn: candidate.renewsOn })}
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <button type="button" onClick={onOpenBillPlan} className="button-secondary w-full sm:w-auto sm:justify-self-start">
        Open Repeating items
      </button>

      <AppOverlay
        id="leftly-subscription-overlay"
        isOpen={isFormOpen}
        title={editing ? 'Edit subscription' : 'Add subscription'}
        description="What it costs and when it renews next."
        desktopPresentation="dialog"
        closeLabel="Close subscription"
        onClose={closeForm}
      >
        <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
          <Field label="Name">
            <input type="text" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Netflix" autoComplete="off" maxLength={60} />
          </Field>
          <Field label="Price each time">
            <input enterKeyHint="done" type="text" inputMode="decimal" value={draft.amount} onChange={(event) => setDraft((current) => ({ ...current, amount: event.target.value }))} placeholder="15.99" autoComplete="off" />
          </Field>
          <Field label="How often">
            <select value={draft.cycle} onChange={(event) => setDraft((current) => ({ ...current, cycle: event.target.value as SubscriptionCycle }))}>
              {SUBSCRIPTION_CYCLES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Next renewal">
            <input type="date" value={draft.renewsOn} onChange={(event) => setDraft((current) => ({ ...current, renewsOn: event.target.value }))} />
          </Field>
          {editing ? (
            <label className="flex items-start gap-3 text-sm text-slate-200">
              <input type="checkbox" className="mt-1" checked={draft.active} onChange={(event) => setDraft((current) => ({ ...current, active: event.target.checked }))} />
              <span>Active. Turn off if you paused or cancelled it; it stops counting toward your totals.</span>
            </label>
          ) : null}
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
              Delete subscription
            </button>
          ) : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={closeForm} className="button-secondary w-full sm:w-auto">Cancel</button>
              <button type="submit" className="button-primary w-full sm:w-auto">{editing ? 'Save' : 'Add subscription'}</button>
            </div>
          </div>
        </form>
      </AppOverlay>
    </div>
  )
}
