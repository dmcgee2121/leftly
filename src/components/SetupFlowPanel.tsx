import { localToday } from '../lib/accounts'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { FALLBACK_CATEGORY, normalizeCategoryName } from '../lib/categories'
import type { BudgetCategory, BudgetPeriod, PayCadence, RecurringFrequency, RecurringItemTemplate } from '../types/budget'
import { MAIN_BILL_PLAN, buildRecurringPreview } from '../lib/recurring'
import { clearSetupDraft, loadSetupDraft, saveSetupDraft } from '../lib/storage'
import { formatDateRangeLabel } from '../lib/dateLabels'
import { SUBSCRIPTION_CYCLES, type Subscription, type SubscriptionCycle } from '../lib/subscriptions'
import { suggestedSetAside } from '../lib/setAside'

const buttonStyles = {
  primary: 'button-primary',
  secondary: 'button-secondary',
}

const cadenceOptions: Array<{ value: PayCadence; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
]

const frequencyOptions: Array<{ value: RecurringFrequency; label: string }> = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'every-pay-period', label: 'Every paycheck (a share, like $525 of rent)' },
  { value: 'one-time', label: 'One-time' },
]

type SetupStep = 1 | 2 | 3

type SetupRecurringDraft = {
  id: string
  name: string
  amount: string
  category: BudgetCategory
  frequency: RecurringFrequency
  monthlyDueDay: string
  anchorDate: string
  /** Save up for this bill a little from every paycheck (LFT-060, same as in Bill Plan). */
  setAsideEnabled: boolean
  setAsideAmount: string
  /** Power, water: the amount changes each time (same as in Bill Plan). */
  amountVaries: boolean
}

type SetupSubscriptionDraft = {
  id: string
  name: string
  amount: string
  cycle: SubscriptionCycle
  renewsOn: string
}

type SetupDraft = {
  step: SetupStep
  cadence: PayCadence
  income: string
  startDate: string
  endDate: string
  addRecurringBill: boolean
  recurringItems: SetupRecurringDraft[]
  /** Subscriptions can be added in the same step as bills (LFT-055). */
  addSubscriptions: boolean
  subscriptionItems: SetupSubscriptionDraft[]
}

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

    if (!draft.addRecurringBill) {
      return {
        templates: [],
        templatesReady: 0,
        skippedBlankRows: 0,
        partialRows: 0,
        dueThisPeriodCount: 0,
        status: 'No regular bills yet. That is fine. You can start with income only.',
      }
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
        status: 'Finish any bill card you started, or clear it before setup can save your Bill Plan items.',
      }
    }

    if (recurringCollection.templates.length === 0) {
      return {
        templates: [],
        templatesReady: 0,
        skippedBlankRows: recurringCollection.blankRows,
        partialRows: 0,
        dueThisPeriodCount: 0,
        status: 'No regular bills yet. That is fine. You can start with income only.',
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
          ? `${dueThisPeriodTemplateIds.size} Bill Plan item${dueThisPeriodTemplateIds.size === 1 ? '' : 's'} will be added to your first pay period.`
          : 'Your Bill Plan items will be saved, even if none are due in this pay period yet.',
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

    if (!draft.addRecurringBill) {
      onFinish({
        period: periodValidation.period,
        subscriptions: subscriptionCollection.subscriptions,
      })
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

  function updateSubscriptionItem(itemId: string, updates: Partial<SetupSubscriptionDraft>) {
    setDraft((current) => ({
      ...current,
      subscriptionItems: current.subscriptionItems.map((item) => (item.id === itemId ? { ...item, ...updates } : item)),
    }))
  }

  function addAnotherSubscription() {
    setDraft((current) => ({ ...current, subscriptionItems: [...current.subscriptionItems, createEmptySubscriptionDraft()] }))
  }

  function removeSubscription(itemId: string) {
    setDraft((current) => {
      const nextItems = current.subscriptionItems.filter((item) => item.id !== itemId)
      return { ...current, subscriptionItems: nextItems.length > 0 ? nextItems : [createEmptySubscriptionDraft()] }
    })
  }

  function updateRecurringItem(itemId: string, updates: Partial<SetupRecurringDraft>) {
    setDraft((current) => ({
      ...current,
      recurringItems: current.recurringItems.map((item) => (item.id === itemId ? { ...item, ...updates } : item)),
    }))
  }

  function addAnotherBill() {
    setDraft((current) => ({
      ...current,
      recurringItems: [...current.recurringItems, createEmptyRecurringDraft()],
    }))
  }

  function removeBill(itemId: string) {
    setDraft((current) => {
      const nextItems = current.recurringItems.filter((item) => item.id !== itemId)
      return {
        ...current,
        recurringItems: nextItems.length > 0 ? nextItems : [createEmptyRecurringDraft()],
      }
    })
  }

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

  return renderPanel(
    'Add regular bills',
    'Optional. You can always add these later from Bill Plan.',
    <form className="grid gap-4" onSubmit={handleFinish}>
      <div className="leftly-panel-section">
        <p className="text-sm font-semibold text-white">Your first paycheck</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SummaryCard label="Pay schedule" value={cadenceOptions.find((option) => option.value === draft.cadence)?.label ?? draft.cadence} />
          <SummaryCard label="Paycheck" value={draft.income ? formatCurrency(Number(draft.income)) : 'Add amount'} />
          <SummaryCard
            label="Pay period"
            value={draft.startDate && draft.endDate ? formatDateRangeLabel(draft.startDate, draft.endDate) : 'Choose your dates'}
          />
          <SummaryCard
            label="Bill Plan items ready"
            value={
              draft.addRecurringBill
                ? setupReview?.templatesReady
                  ? `${setupReview.templatesReady} ready`
                  : 'None yet'
                : 'Skipping for now'
            }
            detail={
              draft.addRecurringBill
                ? setupReview?.skippedBlankRows
                  ? `${setupReview.skippedBlankRows} blank row${setupReview.skippedBlankRows === 1 ? '' : 's'} will be ignored.`
                  : undefined
                : undefined
            }
          />
        </div>
        <p className="text-sm leading-6 text-slate-400">{setupReview?.status ?? 'Complete the steps below to see your setup review.'}</p>
      </div>

      <label className="leftly-selection-card">
        <input
          type="checkbox"
          checked={draft.addRecurringBill}
          onChange={(event) => setDraft((current) => ({ ...current, addRecurringBill: event.target.checked }))}
          className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
        />
        <span>
          <span className="block font-semibold">Add regular bills now</span>
          <span className="mt-1 block text-sm leading-6 text-slate-400">Rent, phone, car payment and other bills that repeat.</span>
        </span>
      </label>

      {draft.addRecurringBill ? (
        <div className="leftly-panel-section">
          <div className="grid gap-1">
            <p className="leftly-panel-label">Bill Plan items</p>
            <p className="leftly-panel-copy">Add one or more. Blank rows are ignored.</p>
          </div>

          <div className="grid gap-3">
            {draft.recurringItems.map((item, index) => (
              <article key={item.id} className="leftly-setup-bill-card">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Bill {index + 1}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-400">Name and amount are required if you want to save this bill.</p>
                  </div>
                  {draft.recurringItems.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeBill(item.id)}
                      className="button-secondary w-full sm:w-auto"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Name">
                    <input
                      value={item.name}
                      onChange={(event) => updateRecurringItem(item.id, { name: event.target.value })}
                      placeholder="Rent"
                    />
                  </Field>
                  <Field label={item.amountVaries ? 'Usual bill amount' : 'Full bill amount'}>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.amount}
                      onChange={(event) => updateRecurringItem(item.id, { amount: event.target.value })}
                      placeholder="1200"
                    />
                  </Field>
                  <Field label="Category">
                    <select
                      value={item.category}
                      onChange={(event) => updateRecurringItem(item.id, { category: event.target.value as BudgetCategory })}
                    >
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Frequency">
                    <select
                      value={item.frequency}
                      onChange={(event) => updateRecurringItem(item.id, { frequency: event.target.value as RecurringFrequency })}
                    >
                      {frequencyOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {item.frequency === 'monthly' ? (
                    <Field label="Monthly due day">
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={item.monthlyDueDay}
                        onChange={(event) => updateRecurringItem(item.id, { monthlyDueDay: event.target.value })}
                        placeholder="1"
                      />
                    </Field>
                  ) : null}
                  {item.frequency !== 'monthly' ? (
                    <Field label="Anchor date">
                      <input
                        type="date"
                        value={item.anchorDate}
                        onChange={(event) => updateRecurringItem(item.id, { anchorDate: event.target.value })}
                      />
                    </Field>
                  ) : null}
                </div>

                <SetupBillOptions item={item} cadence={draft.cadence} onChange={(updates) => updateRecurringItem(item.id, updates)} />
              </article>
            ))}
          </div>

          <div className="leftly-action-grid">
            <button type="button" onClick={addAnotherBill} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
              Add another bill
            </button>
          </div>

          <p className="text-sm leading-6 text-slate-400">
            Use the bill&apos;s usual due day for monthly items, or the most recent matching date for weekly, biweekly, and every-pay-period items.
          </p>
        </div>
      ) : null}

      <label className="leftly-selection-card">
        <input
          type="checkbox"
          checked={draft.addSubscriptions}
          onChange={(event) => setDraft((current) => ({ ...current, addSubscriptions: event.target.checked }))}
          className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
        />
        <span>
          <span className="block font-semibold">Add subscriptions now</span>
          <span className="mt-1 block text-sm leading-6 text-slate-400">Streaming, apps, memberships and other charges that renew.</span>
        </span>
      </label>

      {draft.addSubscriptions ? (
        <div className="leftly-panel-section">
          <div className="grid gap-1">
            <p className="leftly-panel-label">Subscriptions</p>
            <p className="leftly-panel-copy">Add one or more. Blank rows are ignored. You can change them later in Subscriptions.</p>
          </div>

          <div className="grid gap-3">
            {draft.subscriptionItems.map((item, index) => (
              <article key={item.id} className="leftly-setup-bill-card">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white">Subscription {index + 1}</p>
                  {draft.subscriptionItems.length > 1 ? (
                    <button type="button" onClick={() => removeSubscription(item.id)} className="button-secondary">
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Subscription name">
                    <input value={item.name} onChange={(event) => updateSubscriptionItem(item.id, { name: event.target.value })} placeholder="Netflix" />
                  </Field>
                  <Field label="Subscription amount">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={item.amount}
                      onChange={(event) => updateSubscriptionItem(item.id, { amount: event.target.value })}
                      placeholder="15.49"
                    />
                  </Field>
                  <Field label="Renews">
                    <select value={item.cycle} onChange={(event) => updateSubscriptionItem(item.id, { cycle: event.target.value as SubscriptionCycle })}>
                      {SUBSCRIPTION_CYCLES.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Next renewal">
                    <input type="date" value={item.renewsOn} onChange={(event) => updateSubscriptionItem(item.id, { renewsOn: event.target.value })} />
                  </Field>
                </div>
              </article>
            ))}
          </div>

          <div className="leftly-action-grid">
            <button type="button" onClick={addAnotherSubscription} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
              Add another subscription
            </button>
          </div>
        </div>
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}

      <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
        <div className="leftly-action-grid">
          <button type="button" onClick={goBack} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
            Back
          </button>
          <button
            type="button"
            onClick={() => {
              const validation = validatePayPeriodDraft(draft, true)
              if (!validation.ok) {
                setError(validation.error)
                setDraft((current) => ({ ...current, step: 2 }))
                return
              }

              const subscriptionCollection = collectSubscriptions(draft)
              if (!subscriptionCollection.ok) {
                setError(subscriptionCollection.error)
                return
              }

              onFinish({ period: validation.period, subscriptions: subscriptionCollection.subscriptions })
            }}
            className={`${buttonStyles.secondary} w-full sm:w-auto`}
          >
            Start without regular bills
          </button>
          <button type="submit" className={`${buttonStyles.primary} w-full sm:w-auto`}>
            Start my first paycheck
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
    <section className="leftly-shell leftly-shell-accent overflow-hidden p-4 sm:p-5">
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
        return { ok: false, error: `Bill ${index + 1}: ${validation.error}` }
      }
      continue
    }

    templates.push(validation.template)
  }

  return { ok: true, templates, blankRows, partialRows }
}

function validateRecurringDraft(
  draft: SetupRecurringDraft,
):
  | { kind: 'blank' }
  | { kind: 'partial'; error: string }
  | { kind: 'complete'; template: RecurringItemTemplate } {
  const hasName = draft.name.trim().length > 0
  const hasAmount = draft.amount.trim().length > 0
  const hasContent = hasName || hasAmount

  if (!hasContent) {
    return { kind: 'blank' }
  }

  if (!hasName) {
    return { kind: 'partial', error: 'Enter a bill name.' }
  }
  if (!hasAmount) {
    return { kind: 'partial', error: 'Enter a bill amount.' }
  }

  const amount = Number(draft.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { kind: 'partial', error: 'Enter a bill amount greater than $0.' }
  }
  if (!draft.category) {
    return { kind: 'partial', error: 'Choose a category.' }
  }
  if (draft.frequency === 'monthly') {
    const dueDay = Number(draft.monthlyDueDay)
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
      return { kind: 'partial', error: 'Enter a monthly due day from 1 to 31.' }
    }
  } else if (!draft.anchorDate) {
    return { kind: 'partial', error: 'Choose the first date this bill occurs.' }
  }
  const setAsideAmount = Number(draft.setAsideAmount)
  if (draft.setAsideEnabled && (!draft.setAsideAmount.trim() || !Number.isFinite(setAsideAmount) || setAsideAmount <= 0)) {
    return { kind: 'partial', error: 'Enter how much to set aside from each paycheck, or turn saving up off.' }
  }

  return {
    kind: 'complete',
    template: {
      id: crypto.randomUUID(),
      name: draft.name.trim(),
      amount,
      category: draft.category,
      kind: 'bill',
      planName: MAIN_BILL_PLAN,
      frequency: draft.frequency,
      dueDay: draft.frequency === 'monthly' ? Number(draft.monthlyDueDay) : undefined,
      anchorDate: draft.frequency === 'monthly' ? undefined : draft.anchorDate,
      ...(draft.setAsideEnabled ? { setAsideEnabled: true, setAsideAmount: Math.round(setAsideAmount * 100) / 100 } : {}),
      ...(draft.amountVaries ? { amountVaries: true } : {}),
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  }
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
    addRecurringBill: false,
    recurringItems: [createEmptyRecurringDraft()],
    addSubscriptions: false,
    subscriptionItems: [createEmptySubscriptionDraft()],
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
  const draft = value as Partial<SetupDraft> | null
  const recurringItems = Array.isArray(draft?.recurringItems)
    ? draft.recurringItems.map((item) => normalizeSetupRecurringDraft(item, categories))
    : [createEmptyRecurringDraft()]

  return {
    step: draft?.step === 2 || draft?.step === 3 ? draft.step : 1,
    cadence:
      draft?.cadence === 'weekly' || draft?.cadence === 'biweekly' || draft?.cadence === 'monthly'
        ? draft.cadence
        : defaultPayCadence,
    income: typeof draft?.income === 'string' ? draft.income : '',
    startDate: typeof draft?.startDate === 'string' ? draft.startDate : '',
    endDate: typeof draft?.endDate === 'string' ? draft.endDate : '',
    addRecurringBill: typeof draft?.addRecurringBill === 'boolean' ? draft.addRecurringBill : false,
    recurringItems: recurringItems.length > 0 ? recurringItems : [createEmptyRecurringDraft()],
    addSubscriptions: typeof draft?.addSubscriptions === 'boolean' ? draft.addSubscriptions : false,
    subscriptionItems:
      Array.isArray(draft?.subscriptionItems) && draft.subscriptionItems.length > 0
        ? draft.subscriptionItems.map(normalizeSetupSubscriptionDraft)
        : [createEmptySubscriptionDraft()],
  }
}

function getSetupDraftMarker(draft: SetupDraft) {
  return JSON.stringify({
    step: draft.step,
    cadence: draft.cadence,
    income: draft.income,
    startDate: draft.startDate,
    endDate: draft.endDate,
    addRecurringBill: draft.addRecurringBill,
    recurringItems: draft.recurringItems,
    addSubscriptions: draft.addSubscriptions,
    subscriptionItems: draft.subscriptionItems,
  })
}

function normalizeSetupRecurringDraft(value: unknown, categories: BudgetCategory[]): SetupRecurringDraft {
  const item = value as Partial<SetupRecurringDraft> | null
  const normalizedCategory = normalizeCategoryName(item?.category)
  return {
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(),
    name: typeof item?.name === 'string' ? item.name : '',
    amount: typeof item?.amount === 'string' ? item.amount : '',
    category: normalizedCategory && categories.includes(normalizedCategory) ? normalizedCategory : categories[0] ?? FALLBACK_CATEGORY,
    frequency:
      item?.frequency === 'monthly' ||
      item?.frequency === 'weekly' ||
      item?.frequency === 'biweekly' ||
      item?.frequency === 'every-pay-period' ||
      item?.frequency === 'one-time'
        ? item.frequency
        : 'monthly',
    monthlyDueDay: typeof item?.monthlyDueDay === 'string' ? item.monthlyDueDay : '1',
    anchorDate: typeof item?.anchorDate === 'string' ? item.anchorDate : '',
    setAsideEnabled: item?.setAsideEnabled === true,
    setAsideAmount: typeof item?.setAsideAmount === 'string' ? item.setAsideAmount : '',
    amountVaries: item?.amountVaries === true,
  }
}

/** The two Bill Plan options, right on the setup bill card: save up each paycheck, and amount changes. */
function SetupBillOptions({
  item,
  cadence,
  onChange,
}: {
  item: SetupRecurringDraft
  cadence: PayCadence
  onChange: (updates: Partial<SetupRecurringDraft>) => void
}) {
  const suggestion = suggestedSetAside(Number(item.amount), item.frequency, cadence)
  return (
    <div className="mt-3 grid gap-3 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-3">
      <label className="flex items-start gap-3 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={item.setAsideEnabled}
          onChange={(event) =>
            onChange({
              setAsideEnabled: event.target.checked,
              setAsideAmount: event.target.checked && !item.setAsideAmount && suggestion ? suggestion.toFixed(2) : item.setAsideAmount,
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
      {item.setAsideEnabled ? (
        <>
          <Field label="Set aside from each paycheck">
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={item.setAsideAmount}
              onChange={(event) => onChange({ setAsideAmount: event.target.value })}
              placeholder={suggestion ? suggestion.toFixed(2) : '525'}
            />
          </Field>
          {suggestion ? (
            <p className="text-sm leading-6 text-slate-400">
              To cover {formatCurrency(Number(item.amount))} on a {cadence} paycheck, set aside about{' '}
              <button type="button" className="font-semibold text-cyan-300 underline underline-offset-2" onClick={() => onChange({ setAsideAmount: suggestion.toFixed(2) })}>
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
          checked={item.amountVaries}
          onChange={(event) => onChange({ amountVaries: event.target.checked })}
          className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
        />
        <span>
          <span className="block font-semibold">Amount changes each time</span>
          <span className="mt-1 block text-sm leading-6 text-slate-400">For power or water: Leftly uses an estimate and asks for the real amount when you mark it paid.</span>
        </span>
      </label>
    </div>
  )
}

function createEmptyRecurringDraft(): SetupRecurringDraft {
  const today = localToday()
  return {
    id: crypto.randomUUID(),
    name: '',
    amount: '',
    category: 'Housing',
    frequency: 'monthly',
    monthlyDueDay: '1',
    anchorDate: today,
    setAsideEnabled: false,
    setAsideAmount: '',
    amountVaries: false,
  }
}

function createEmptySubscriptionDraft(): SetupSubscriptionDraft {
  return { id: crypto.randomUUID(), name: '', amount: '', cycle: 'monthly', renewsOn: localToday() }
}

function normalizeSetupSubscriptionDraft(value: unknown): SetupSubscriptionDraft {
  const item = value as Partial<SetupSubscriptionDraft> | null
  return {
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(),
    name: typeof item?.name === 'string' ? item.name : '',
    amount: typeof item?.amount === 'string' ? item.amount : '',
    cycle: item?.cycle === 'weekly' || item?.cycle === 'yearly' ? item.cycle : 'monthly',
    renewsOn: typeof item?.renewsOn === 'string' && item.renewsOn ? item.renewsOn : localToday(),
  }
}

/** Subscriptions from the setup rows. Blank rows are skipped; a row that was started must be finished. */
function collectSubscriptions(
  draft: Pick<SetupDraft, 'addSubscriptions' | 'subscriptionItems'>,
): { ok: true; subscriptions: Subscription[] } | { ok: false; error: string } {
  if (!draft.addSubscriptions) return { ok: true, subscriptions: [] }
  const subscriptions: Subscription[] = []
  for (const [index, item] of draft.subscriptionItems.entries()) {
    const name = item.name.trim()
    const amountText = item.amount.trim()
    if (!name && !amountText) continue
    const label = `Subscription ${index + 1}`
    if (!name) return { ok: false, error: `${label}: enter a name.` }
    const amount = Number(amountText)
    if (!amountText || !Number.isFinite(amount) || amount <= 0) return { ok: false, error: `${label}: enter an amount greater than $0.` }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.renewsOn)) return { ok: false, error: `${label}: choose the next renewal date.` }
    subscriptions.push({
      id: crypto.randomUUID(),
      name,
      amount: Math.round(amount * 100) / 100,
      cycle: item.cycle,
      renewsOn: item.renewsOn,
      active: true,
      createdAt: new Date().toISOString(),
    })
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
