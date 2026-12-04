import { localToday } from '../lib/accounts'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { BudgetCategory, BudgetPeriod, PayCadence, RecurringItemTemplate } from '../types/budget'
import { buildRecurringPreview } from '../lib/recurring'
import { clearSetupDraft, loadSetupDraft, saveSetupDraft } from '../lib/storage'
import { formatDateLabel, formatDateRangeLabel } from '../lib/dateLabels'
import { SUBSCRIPTION_CYCLES, type Subscription } from '../lib/subscriptions'
import {
  describeRecurringDraft,
  isBlankRecurringDraft,
  isBlankSubscriptionDraft,
  normalizeSetupRecurringDraft,
  normalizeSetupSubscriptionDraft,
  summarizeSetupItems,
  validateRecurringDraft,
  validateSubscriptionDraft,
  type SetupRecurringDraft,
  type SetupSubscriptionDraft,
} from '../lib/setupItems'
import { SetupItemEntry, type SetupEntryValue } from './SetupItemEntry'

const buttonStyles = {
  primary: 'button-primary',
  secondary: 'button-secondary',
}

const cadenceOptions: Array<{ value: PayCadence; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
]


type SetupStep = 1 | 2 | 3

type SetupDraft = {
  step: SetupStep
  cadence: PayCadence
  income: string
  startDate: string
  endDate: string
  /** Saved bills and other repeating spending, added one at a time. */
  recurringItems: SetupRecurringDraft[]
  /** Saved subscriptions (LFT-055), added the same way. */
  subscriptionItems: SetupSubscriptionDraft[]
}

/** Step 3 shows either the list of saved items or one item's form, never a stack of forms. */
type ItemScreen = { mode: 'list' } | { mode: 'add'; round: number } | { mode: 'edit'; id: string }

type SetupResult = {
  period: BudgetPeriod
  recurringTemplates?: RecurringItemTemplate[]
  subscriptions?: Subscription[]
}

type SetupReview = {
  templates: RecurringItemTemplate[]
  templatesReady: number
  skippedBlankRows: number
  partialRows: number
  dueThisPeriodCount: number
  status: string
}

export function SetupFlowPanel({
  defaultPayCadence,
  categories,
  activeBudgetPeriod,
  onClose,
  onClearDraft,
  onFinish,
}: {
  defaultPayCadence: PayCadence
  categories: BudgetCategory[]
  activeBudgetPeriod: BudgetPeriod | null
  onClose: () => void
  onClearDraft: (clearDraft: () => void) => void
  onFinish: (result: SetupResult) => void
}) {
  const [draft, setDraft] = useState<SetupDraft>(() => loadOrCreateDraft(activeBudgetPeriod, defaultPayCadence, categories))
  const [error, setError] = useState('')
  const [clearedDraftMarker, setClearedDraftMarker] = useState<string | null>(null)

  useEffect(() => {
    if (activeBudgetPeriod) {
      clearSetupDraft()
      return
    }

    if (clearedDraftMarker && clearedDraftMarker === getSetupDraftMarker(draft)) {
      clearSetupDraft()
      return
    }

    saveSetupDraft(draft)
  }, [activeBudgetPeriod, clearedDraftMarker, draft])

  useEffect(() => {
    // Each setup step starts at the top so its heading and first field are visible.
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [draft.step])

  const stepTitle = useMemo(() => {
    if (draft.step === 1) {
      return 'Step 1 of 3'
    }
    if (draft.step === 2) {
      return 'Step 2 of 3'
    }
    return 'Step 3 of 3'
  }, [draft.step])

  const canContinue =
    draft.step === 1 ? Boolean(draft.cadence) : draft.step === 2 ? isPayPeriodStepComplete(draft) : true

  const setupReview = useMemo<SetupReview | null>(() => {
    const periodValidation = validatePayPeriodDraft(draft, false)
    if (!periodValidation.ok) {
      return null
    }

    const recurringCollection = collectRecurringTemplates(draft, false)
    if (!recurringCollection.ok) {
      return null
    }
    const dueThisPeriodTemplateIds = new Set<string>()

    if (recurringCollection.templates.length > 0) {
      const preview = buildRecurringPreview({
        templates: recurringCollection.templates,
        period: periodValidation.period,
      })

      for (const item of [...preview.bills, ...preview.setAsides, ...preview.plannedExpenses]) {
        dueThisPeriodTemplateIds.add(item.templateId)
      }
    }

    if (recurringCollection.partialRows > 0) {
      return {
        templates: recurringCollection.templates,
        templatesReady: recurringCollection.templates.length,
        skippedBlankRows: recurringCollection.blankRows,
        partialRows: recurringCollection.partialRows,
        dueThisPeriodCount: dueThisPeriodTemplateIds.size,
        status: 'One item still needs details. Tap it in the list to finish it, or remove it.',
      }
    }

    if (recurringCollection.templates.length === 0) {
      return {
        templates: [],
        templatesReady: 0,
        skippedBlankRows: recurringCollection.blankRows,
        partialRows: 0,
        dueThisPeriodCount: 0,
        status: 'Nothing added yet. That is fine: you can start with your paycheck only and add bills later.',
      }
    }

    return {
      templates: recurringCollection.templates,
      templatesReady: recurringCollection.templates.length,
      skippedBlankRows: recurringCollection.blankRows,
      partialRows: 0,
      dueThisPeriodCount: dueThisPeriodTemplateIds.size,
      status:
        dueThisPeriodTemplateIds.size > 0
          ? `${dueThisPeriodTemplateIds.size} of these land in your first paycheck by their dates. The rest are saved for later paychecks.`
          : 'None of these are due in this paycheck, but they are saved for later paychecks.',
    }
  }, [draft])

  function goBack() {
    setError('')
    setDraft((current) => ({ ...current, step: Math.max(1, current.step - 1) as SetupStep }))
  }

  function goNext() {
    if (draft.step === 1) {
      const income = Number(draft.income)
      if (!Number.isFinite(income) || income <= 0) {
        setError('Enter a paycheck amount greater than $0.')
        return
      }

      setError('')
      setDraft((current) => ({ ...current, step: 2 }))
      return
    }

    if (draft.step === 2) {
      const validation = validatePayPeriodDraft(draft, true)
      if (!validation.ok) {
        setError(validation.error)
        return
      }

      setError('')
      setDraft((current) => ({ ...current, step: 3 }))
    }
  }

  function handleFinish(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()

    const periodValidation = validatePayPeriodDraft(draft, true)
    if (!periodValidation.ok) {
      setError(periodValidation.error)
      setDraft((current) => ({ ...current, step: 2 }))
      return
    }

    const subscriptionCollection = collectSubscriptions(draft)
    if (!subscriptionCollection.ok) {
      setError(subscriptionCollection.error)
      return
    }

    const recurringCollection = collectRecurringTemplates(draft, true)
    if (!recurringCollection.ok) {
      setError(recurringCollection.error)
      return
    }

    onFinish({
      period: periodValidation.period,
      recurringTemplates: recurringCollection.templates,
      subscriptions: subscriptionCollection.subscriptions,
    })
  }

  const [itemScreen, setItemScreen] = useState<ItemScreen>({ mode: 'list' })
  const [lastSaved, setLastSaved] = useState<{ name: string; amount: number } | null>(null)
  const itemsSummary = summarizeSetupItems(draft.recurringItems, draft.subscriptionItems)

  function openAddItem() {
    setError('')
    setLastSaved(null)
    setItemScreen((current) => ({ mode: 'add', round: current.mode === 'add' ? current.round + 1 : 0 }))
  }

  function saveItem(value: SetupEntryValue, next: 'another' | 'finish') {
    setDraft((current) => {
      if (value.type === 'subscription') {
        const item = value.subscription
        const exists = current.subscriptionItems.some((entry) => entry.id === item.id)
        return {
          ...current,
          // Switching type while editing moves the item between the lists.
          recurringItems: current.recurringItems.filter((entry) => entry.id !== item.id),
          subscriptionItems: exists ? current.subscriptionItems.map((entry) => (entry.id === item.id ? item : entry)) : [...current.subscriptionItems, item],
        }
      }
      const item = value.recurring
      const exists = current.recurringItems.some((entry) => entry.id === item.id)
      return {
        ...current,
        subscriptionItems: current.subscriptionItems.filter((entry) => entry.id !== item.id),
        recurringItems: exists ? current.recurringItems.map((entry) => (entry.id === item.id ? item : entry)) : [...current.recurringItems, item],
      }
    })
    const saved = value.type === 'subscription' ? value.subscription : value.recurring
    setLastSaved({ name: saved.name.trim(), amount: Number(saved.amount) })
    setError('')
    // A fresh, empty form right away for the next item; otherwise back to the list to review.
    setItemScreen((current) => (next === 'another' ? { mode: 'add', round: current.mode === 'add' ? current.round + 1 : 0 } : { mode: 'list' }))
  }

  function removeItem(itemId: string) {
    setDraft((current) => ({
      ...current,
      recurringItems: current.recurringItems.filter((item) => item.id !== itemId),
      subscriptionItems: current.subscriptionItems.filter((item) => item.id !== itemId),
    }))
    setItemScreen({ mode: 'list' })
  }

  function backToList() {
    setError('')
    setItemScreen({ mode: 'list' })
  }

  useEffect(() => {
    // The list opens at the top, with the total and the first items in view.
    if (itemScreen.mode === 'list') window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [itemScreen.mode])

  function clearDraft() {
    clearSetupDraft()
    setError('')
    const nextDraft = getInitialDraft(defaultPayCadence)
    setClearedDraftMarker(getSetupDraftMarker(nextDraft))
    setDraft(nextDraft)
  }

  if (draft.step === 1) {
    return renderPanel(
      'Start with your paycheck',
      'Tell Leftly how much this paycheck gives you to work with.',
      <>
        <div className="leftly-panel-section">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Paycheck amount">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={draft.income}
                onChange={(event) => setDraft((current) => ({ ...current, income: event.target.value }))}
                placeholder="3200"
              />
            </Field>
            <Field label="How often are you paid?">
              <select
                value={draft.cadence}
                onChange={(event) => setDraft((current) => ({ ...current, cadence: event.target.value as PayCadence }))}
              >
                {cadenceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="leftly-panel-copy">You can change these later. Your progress saves on this device as you go.</p>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
          <div className="leftly-action-grid">
            <button type="button" onClick={goNext} className={`${buttonStyles.primary} w-full sm:w-auto`}>
              Choose pay period dates
            </button>
          </div>
        </div>
      </>,
      stepTitle,
      onClose,
      () => onClearDraft(clearDraft),
      draft.step,
    )
  }

  if (draft.step === 2) {
    return renderPanel(
      'When does this paycheck need to last?',
      'Choose the dates this paycheck covers.',
      <>
        <div className="leftly-panel-section">

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Start date">
              <input
                type="date"
                value={draft.startDate}
                onChange={(event) => setDraft((current) => ({ ...current, startDate: event.target.value }))}
              />
            </Field>
            <Field label="End date">
              <input
                type="date"
                value={draft.endDate}
                onChange={(event) => setDraft((current) => ({ ...current, endDate: event.target.value }))}
              />
            </Field>
          </div>
        </div>

        <p className="leftly-panel-copy">Leftly uses these dates to show what is due before your next paycheck.</p>

        {error ? <ErrorBanner message={error} /> : null}

        <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
          <div className="leftly-action-grid">
            <button type="button" onClick={goBack} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
              Back
            </button>
            <button type="button" onClick={goNext} className={`${buttonStyles.primary} w-full sm:w-auto`} disabled={!canContinue}>
              Review regular bills
            </button>
          </div>
        </div>
      </>,
      stepTitle,
      onClose,
      () => onClearDraft(clearDraft),
      draft.step,
    )
  }

  const editingItem: SetupEntryValue | undefined =
    itemScreen.mode === 'edit'
      ? (() => {
          const recurring = draft.recurringItems.find((item) => item.id === itemScreen.id)
          if (recurring) return { type: recurring.kind === 'bill' ? 'bill' : 'other', recurring } as const
          const subscription = draft.subscriptionItems.find((item) => item.id === itemScreen.id)
          return subscription ? ({ type: 'subscription', subscription } as const) : undefined
        })()
      : undefined

  if (itemScreen.mode === 'add' || editingItem) {
    return renderPanel(
      editingItem ? 'Edit item' : 'Add a bill or expense',
      editingItem ? 'Change it, or remove it from your list.' : 'Save each one, then add the next.',
      <SetupItemEntry
        key={itemScreen.mode === 'add' ? `add-${itemScreen.round}` : `edit-${editingItem?.type === 'subscription' ? editingItem.subscription.id : editingItem?.recurring.id}`}
        initial={editingItem}
        cadence={draft.cadence}
        categories={categories}
        summary={itemsSummary}
        lastSaved={itemScreen.mode === 'add' ? lastSaved : null}
        onSave={saveItem}
        onCancel={backToList}
        onRemove={editingItem ? () => removeItem(editingItem.type === 'subscription' ? editingItem.subscription.id : editingItem.recurring.id) : undefined}
      />,
      stepTitle,
      onClose,
      () => onClearDraft(clearDraft),
      draft.step,
    )
  }

  const listGroups = [
    { title: 'Bills', items: draft.recurringItems.filter((item) => item.kind === 'bill') },
    { title: 'Subscriptions', items: draft.subscriptionItems },
    { title: 'Other spending', items: draft.recurringItems.filter((item) => item.kind === 'planned-expense') },
  ].filter((group) => group.items.length > 0)

  return renderPanel(
    'Your bills and expenses',
    itemsSummary.count > 0 ? 'Review what you added. Tap one to change it.' : 'Optional. Add them one at a time, or start with just your paycheck.',
    <form className="grid gap-4" onSubmit={handleFinish}>
      <div className="leftly-panel-section">
        <div className="grid grid-cols-2 gap-3">
          <SummaryCard label="Paycheck" value={draft.income ? formatCurrency(Number(draft.income)) : 'Add amount'} />
          <SummaryCard
            label="Pay period"
            value={draft.startDate && draft.endDate ? formatDateRangeLabel(draft.startDate, draft.endDate) : 'Choose your dates'}
          />
        </div>
        <div className="leftly-shell-faint flex items-baseline justify-between gap-3 p-3" data-testid="setup-items-total">
          <span className="text-sm text-slate-300">
            {itemsSummary.count} item{itemsSummary.count === 1 ? '' : 's'} added
          </span>
          <span className="text-lg font-semibold text-white">{formatCurrency(itemsSummary.total)}</span>
        </div>
        <p className="text-sm leading-6 text-slate-400">{setupReview?.status}</p>
      </div>

      {listGroups.length > 0 ? (
        <div className="grid gap-4">
          {listGroups.map((group) => (
            <section key={group.title} aria-label={group.title} className="grid gap-2">
              <h4 className="px-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{group.title}</h4>
              {group.items.map((item) => {
                const isSubscription = !('kind' in item)
                const result = isSubscription ? validateSubscriptionDraft(item) : validateRecurringDraft(item)
                const detail = isSubscription
                  ? `${SUBSCRIPTION_CYCLES.find((cycle) => cycle.value === item.cycle)?.label ?? 'Monthly'}, next ${formatDateLabel(item.renewsOn)}`
                  : describeRecurringDraft(item)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setError('')
                      setItemScreen({ mode: 'edit', id: item.id })
                    }}
                    className="leftly-shell-soft flex min-h-[3.25rem] w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
                    aria-label={`Edit ${item.name || 'item'}`}
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-semibold text-white">{item.name || 'Unnamed item'}</span>
                      <span className={`block text-xs ${result.kind === 'complete' ? 'text-slate-400' : 'text-amber-300'}`}>
                        {result.kind === 'complete' ? detail : 'Needs details: tap to finish'}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-white">{Number(item.amount) > 0 ? formatCurrency(Number(item.amount)) : '—'}</span>
                  </button>
                )
              })}
            </section>
          ))}
        </div>
      ) : null}

      <button type="button" onClick={openAddItem} className={`${itemsSummary.count > 0 ? buttonStyles.secondary : buttonStyles.primary} w-full`}>
        {itemsSummary.count > 0 ? '+ Add another item' : '+ Add a bill or expense'}
      </button>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
        <div className="leftly-action-grid">
          <button type="submit" className={`${itemsSummary.count > 0 ? buttonStyles.primary : buttonStyles.secondary} w-full sm:w-auto`}>
            {itemsSummary.count > 0 ? 'Start my first paycheck' : 'Start with just my paycheck'}
          </button>
          <button type="button" onClick={goBack} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
            Back
          </button>
        </div>
      </div>
    </form>,
    stepTitle,
    onClose,
    () => onClearDraft(clearDraft),
    draft.step,
  )
}

function renderPanel(
  title: string,
  description: string,
  content: ReactNode,
  stepTitle: string,
  onClose: () => void,
  onClearDraft: () => void,
  stepNumber: number,
) {
  return (
    <section className="leftly-shell leftly-shell-accent overflow-clip p-4 sm:p-5">
      <div className="border-b border-slate-800/70 pb-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-[0.22em] text-cyan-200/70">{stepTitle}</p>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={onClearDraft} className="leftly-text-action">
              Start over
            </button>
            <button type="button" onClick={onClose} className="leftly-text-action" aria-label="Exit setup">
              Exit
            </button>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((step) => (
            <span key={step} className={`h-1 rounded-full ${step <= stepNumber ? 'bg-cyan-300' : 'bg-slate-700/70'}`} />
          ))}
        </div>
        <h3 className="mt-3 text-lg font-semibold text-white">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-400">{description}</p>
      </div>
      <div className="mt-4">{content}</div>
    </section>
  )
}

function validatePayPeriodDraft(draft: SetupDraft, strict: boolean): { ok: true; period: BudgetPeriod } | { ok: false; error: string } {
  const income = Number(draft.income)
  if (strict && (!Number.isFinite(income) || income <= 0)) {
    return { ok: false, error: 'Enter a paycheck amount greater than $0.' }
  }

  if (strict && !draft.startDate) {
    return { ok: false, error: 'Choose a start date.' }
  }

  if (strict && !draft.endDate) {
    return { ok: false, error: 'Choose an end date.' }
  }

  if (strict && draft.endDate < draft.startDate) {
    return { ok: false, error: 'Choose an end date on or after the start date.' }
  }

  return {
    ok: true,
    period: {
      cadence: draft.cadence,
      income: Number.isFinite(income) ? income : 0,
      startDate: draft.startDate,
      endDate: draft.endDate,
    },
  }
}

function collectRecurringTemplates(
  draft: SetupDraft,
  strict: boolean,
): { ok: true; templates: RecurringItemTemplate[]; blankRows: number; partialRows: number } | { ok: false; error: string } {
  const templates: RecurringItemTemplate[] = []
  let blankRows = 0
  let partialRows = 0

  for (let index = 0; index < draft.recurringItems.length; index += 1) {
    const item = draft.recurringItems[index]
    const validation = validateRecurringDraft(item)

    if (validation.kind === 'blank') {
      blankRows += 1
      continue
    }

    if (validation.kind === 'partial') {
      partialRows += 1
      if (strict) {
        return { ok: false, error: `${item.name.trim() || `Item ${index + 1}`}: ${validation.error} Tap it in the list to finish it.` }
      }
      continue
    }

    templates.push(validation.template)
  }

  return { ok: true, templates, blankRows, partialRows }
}

function isPayPeriodStepComplete(draft: SetupDraft) {
  const income = Number(draft.income)
  return Boolean(draft.startDate && draft.endDate && Number.isFinite(income) && income > 0 && draft.endDate >= draft.startDate)
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}

function getInitialDraft(defaultPayCadence: PayCadence): SetupDraft {
  const today = new Date()
  const end = new Date(today)
  end.setDate(end.getDate() + 13)

  return {
    step: 1,
    cadence: defaultPayCadence,
    income: '',
    startDate: localToday(today),
    endDate: localToday(end),
    recurringItems: [],
    subscriptionItems: [],
  }
}

function loadOrCreateDraft(activeBudgetPeriod: BudgetPeriod | null, defaultPayCadence: PayCadence, categories: BudgetCategory[]): SetupDraft {
  const storedDraft = loadSetupDraft(activeBudgetPeriod)
  if (storedDraft) {
    return normalizeSetupDraft(storedDraft, defaultPayCadence, categories)
  }

  return getInitialDraft(defaultPayCadence)
}

function normalizeSetupDraft(value: unknown, defaultPayCadence: PayCadence, categories: BudgetCategory[]): SetupDraft {
  const draft = value as (Partial<SetupDraft> & { addRecurringBill?: boolean; addSubscriptions?: boolean }) | null
  // Drafts saved before items were added one at a time had an on/off switch and could hold blank rows.
  const recurringItems =
    Array.isArray(draft?.recurringItems) && draft.addRecurringBill !== false
      ? draft.recurringItems.map((item) => normalizeSetupRecurringDraft(item, categories)).filter((item) => !isBlankRecurringDraft(item))
      : []
  const subscriptionItems =
    Array.isArray(draft?.subscriptionItems) && draft.addSubscriptions !== false
      ? draft.subscriptionItems.map(normalizeSetupSubscriptionDraft).filter((item) => !isBlankSubscriptionDraft(item))
      : []

  return {
    step: draft?.step === 2 || draft?.step === 3 ? draft.step : 1,
    cadence:
      draft?.cadence === 'weekly' || draft?.cadence === 'biweekly' || draft?.cadence === 'monthly'
        ? draft.cadence
        : defaultPayCadence,
    income: typeof draft?.income === 'string' ? draft.income : '',
    startDate: typeof draft?.startDate === 'string' ? draft.startDate : '',
    endDate: typeof draft?.endDate === 'string' ? draft.endDate : '',
    recurringItems,
    subscriptionItems,
  }
}

function getSetupDraftMarker(draft: SetupDraft) {
  return JSON.stringify({
    step: draft.step,
    cadence: draft.cadence,
    income: draft.income,
    startDate: draft.startDate,
    endDate: draft.endDate,
    recurringItems: draft.recurringItems,
    subscriptionItems: draft.subscriptionItems,
  })
}

/** Subscriptions from the saved setup items. An item that still needs details stops setup with its name. */
function collectSubscriptions(draft: Pick<SetupDraft, 'subscriptionItems'>): { ok: true; subscriptions: Subscription[] } | { ok: false; error: string } {
  const subscriptions: Subscription[] = []
  for (const [index, item] of draft.subscriptionItems.entries()) {
    const result = validateSubscriptionDraft(item)
    if (result.kind === 'blank') continue
    if (result.kind === 'partial') {
      return { ok: false, error: `${item.name.trim() || `Subscription ${index + 1}`}: ${result.error} Tap it in the list to finish it.` }
    }
    subscriptions.push(result.subscription)
  }
  return { ok: true, subscriptions }
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <p className="leftly-banner-danger" role="alert">
      {message}
    </p>
  )
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="leftly-shell-faint grid gap-1 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-white break-words">{value}</p>
      {detail ? <p className="text-xs leading-5 text-slate-400">{detail}</p> : null}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="leftly-field">
      <span>{label}</span>
      <span className="leftly-input-shell">
        {children}
      </span>
    </label>
  )
}
