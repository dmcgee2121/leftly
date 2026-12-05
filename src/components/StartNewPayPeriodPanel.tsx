import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Bill, BudgetPeriod, PayCadence, RecurringItemTemplate } from '../types/budget'
import { buildRecurringPreview, previewItemKey, type RecurringPreviewItem } from '../lib/recurring'
import { sortUnpaidForNextPeriod } from '../lib/nextPaycheck'
import { subscriptionChargesInPeriod, type Subscription } from '../lib/subscriptions'
import { calculateRolloverAvailable } from '../lib/budgetMath'
import { roundCurrencyAmount } from '../lib/appHelpers'
import { formatDateLabel, formatDateRangeLabel } from '../lib/dateLabels'

import { startPaycheckDatesProblem, startPaycheckSteps } from '../lib/startPaycheckSteps'

const buttonStyles = {
  primary: 'button-primary',
  secondary: 'button-secondary',
}

const cadenceOptions: Array<{ value: PayCadence; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
]
type StartNewPeriodDraft = {
  income: string
  cadence: PayCadence
  startDate: string
  endDate: string
  generateRecurring: boolean
  carryCategoryTargets: boolean
}

type CurrentPayPeriodReview = {
  periodLabel: string
  income: number
  totalBills: number
  paidBillsCount: number
  unpaidBillsCount: number
  unpaidBills: Bill[]
  totalExpenses: number
  totalSetAsides: number
  leftover: number
  /** Part of each bill (by id) paid from set-aside money; that part was not charged to this pay period. */
  setAsideCoverage?: Record<string, number>
  topCategory: { category: string; total: number } | null
}

type CarryoverMode = 'all' | 'choose' | 'skip'

function getBillDedupKey(bill: {
  name: string
  amount: number
  category: string
  dueDate?: string
  dateLabel?: string
  templateId?: string
}) {
  const templateKey = bill.templateId ? `template:${bill.templateId}` : `name:${bill.name.trim().toLowerCase()}`
  const amountKey = `amount:${bill.amount.toFixed(2)}`
  const categoryKey = `category:${bill.category}`
  const dueDateKey = `due:${bill.dueDate || bill.dateLabel || ''}`
  return [templateKey, amountKey, categoryKey, dueDateKey].join('|')
}

export function StartNewPayPeriodPanel({
  currentPayPeriod,
  currentReview,
  templates,
  subscriptions = [],
  estimateLeftOver,
  categoryTargetCount,
  isOpen,
  defaultPayCadence,
  initialDraft,
  onClose,
  onSubmit,
}: {
  currentPayPeriod: BudgetPeriod | null
  currentReview: CurrentPayPeriodReview | null
  templates: RecurringItemTemplate[]
  subscriptions?: Subscription[]
  /** Money left over the next pay period would start with, worked out exactly as starting it would. */
  estimateLeftOver?: (period: BudgetPeriod, options: { generateRecurring: boolean; carryoverBills: Bill[]; skipKeys: string[] }) => number
  categoryTargetCount: number
  isOpen: boolean
  defaultPayCadence: PayCadence
  initialDraft?: {
    income?: string
    cadence?: PayCadence
    startDate?: string
    endDate?: string
  }
  onClose: () => void
  onSubmit: (
    period: BudgetPeriod,
    options: { generateRecurring: boolean; carryoverBills: Bill[]; carryCategoryTargets: boolean; skipKeys: string[] },
  ) => boolean | void
}) {
  const [draft, setDraft] = useState<StartNewPeriodDraft>(() => ({
    income: initialDraft?.income ?? (currentPayPeriod ? String(currentPayPeriod.income) : ''),
    cadence: initialDraft?.cadence ?? currentPayPeriod?.cadence ?? defaultPayCadence,
    startDate: initialDraft?.startDate ?? currentPayPeriod?.startDate ?? '',
    endDate: initialDraft?.endDate ?? currentPayPeriod?.endDate ?? '',
    generateRecurring: templates.length > 0,
    carryCategoryTargets: true,
  }))
  const [stepIndex, setStepIndex] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const hasMovedStep = useRef(false)
  const [error, setError] = useState('')
  const [applyRollover, setApplyRollover] = useState(false)
  const [carryoverMode, setCarryoverMode] = useState<CarryoverMode>('skip')
  const [selectedCarryoverBillIds, setSelectedCarryoverBillIds] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Repeating items the person unticked in "Coming in"; they are not added to the next paycheck.
  const [skippedKeys, setSkippedKeys] = useState<string[]>([])

  const fullPreview = useMemo(() => {
    if (!draft.generateRecurring || !draft.startDate || !draft.endDate) {
      return { bills: [], setAsides: [], plannedExpenses: [], total: 0 }
    }

    const income = Number(draft.income)
    if (!Number.isFinite(income) || income <= 0 || draft.endDate < draft.startDate) {
      return { bills: [], setAsides: [], plannedExpenses: [], total: 0 }
    }

    return buildRecurringPreview({
      templates: templates.filter((template) => template.isActive),
      period: {
        cadence: draft.cadence,
        income,
        startDate: draft.startDate,
        endDate: draft.endDate,
      },
    })
  }, [draft, templates])

  const isTicked = (item: RecurringPreviewItem) => !skippedKeys.includes(previewItemKey(item))
  const hasValidDates = Boolean(draft.startDate && draft.endDate && draft.endDate >= draft.startDate)
  // Unpaid bills: those already dated in the next pay period move with it; the rest are only offered.
  const { movesByDate, offerToCarry } = useMemo(
    () =>
      hasValidDates
        ? sortUnpaidForNextPeriod(currentReview?.unpaidBills ?? [], { startDate: draft.startDate, endDate: draft.endDate })
        : { movesByDate: [] as Bill[], offerToCarry: currentReview?.unpaidBills ?? [] },
    [currentReview, draft.endDate, draft.startDate, hasValidDates],
  )
  // A repeating bill that moves by date stands in for its own occurrence, so that occurrence is not listed twice.
  const movedOccurrences = new Set(movesByDate.filter((bill) => bill.templateId).map((bill) => `${bill.templateId}:${bill.dueDate}`))
  const comingInBills = fullPreview.bills.filter((item) => !movedOccurrences.has(`${item.templateId}:${item.dateLabel}`))
  const preview = {
    bills: comingInBills.filter(isTicked),
    setAsides: fullPreview.setAsides.filter(isTicked),
    plannedExpenses: fullPreview.plannedExpenses.filter(isTicked),
    total: 0,
  }
  preview.total = preview.bills.length + preview.setAsides.length + preview.plannedExpenses.length
  const movesByDateAmount = roundCurrencyAmount(movesByDate.reduce((sum, bill) => sum + bill.amount, 0))

  function toggleItem(item: RecurringPreviewItem) {
    const key = previewItemKey(item)
    setSkippedKeys((current) => (current.includes(key) ? current.filter((value) => value !== key) : [...current, key]))
  }

  const recurringBillsAmount = preview.bills.reduce((sum, item) => sum + item.amount, 0)
  const setAsidesAmount = preview.setAsides.reduce((sum, item) => sum + item.amount, 0)
  const plannedExpensesAmount = preview.plannedExpenses.reduce((sum, item) => sum + item.amount, 0)
  const estimatedSafeToSpendImpact = recurringBillsAmount + setAsidesAmount + plannedExpensesAmount
  const unpaidBills = offerToCarry
  const unpaidBillsAmount = unpaidBills.reduce((sum, bill) => sum + bill.amount, 0)

  const selectedCarryoverBills = useMemo(() => {
    if (!currentReview || carryoverMode === 'skip') {
      return []
    }

    if (carryoverMode === 'all') {
      return offerToCarry
    }

    const selectedIds = new Set(selectedCarryoverBillIds)
    return offerToCarry.filter((bill) => selectedIds.has(bill.id))
  }, [carryoverMode, currentReview, offerToCarry, selectedCarryoverBillIds])


  const selectedCarryoverAmount = selectedCarryoverBills.reduce((sum, bill) => sum + bill.amount, 0)

  const selectedCarryoverUniqueAmount = useMemo(() => {
    if (selectedCarryoverBills.length === 0) {
      return 0
    }

    const previewKeys = new Set(preview.bills.map((item) => getBillDedupKey(item)))
    // Only the part this pay period was charged for: a part paid from set-aside money never left the leftover.
    const coverage = currentReview?.setAsideCoverage ?? {}
    return roundCurrencyAmount(
      selectedCarryoverBills
        .filter((bill) => !previewKeys.has(getBillDedupKey(bill)))
        .reduce((sum, bill) => sum + Math.max(0, bill.amount - (coverage[bill.id] ?? 0)), 0),
    )
  }, [currentReview, preview.bills, selectedCarryoverBills])

  // "Final Leftly" already has every unpaid bill taken out. A bill that is carried over is counted again in the
  // next pay period, so its amount is added back here; otherwise the same bill would be subtracted twice.
  // Unpaid bills dated inside the next pay period belong to it, so they are added back the same way.
  const datedInNextAmount = useMemo(() => {
    if (!currentReview || !hasValidDates) return 0
    const coverage = currentReview.setAsideCoverage ?? {}
    return roundCurrencyAmount(
      currentReview.unpaidBills
        .filter((bill) => bill.dueDate >= draft.startDate && bill.dueDate <= draft.endDate)
        .reduce((sum, bill) => sum + Math.max(0, bill.amount - (coverage[bill.id] ?? 0)), 0),
    )
  }, [currentReview, draft.endDate, draft.startDate, hasValidDates])
  // A renewal already coming in as a bill or planned spending (ticked, moving by date or carried over) is the
  // same charge, so it is listed once, matched the same way as when the paycheck is running.
  const renewals = hasValidDates
    ? subscriptionChargesInPeriod(subscriptions, { startDate: draft.startDate, endDate: draft.endDate }, [
        ...preview.bills,
        ...preview.plannedExpenses,
        ...movesByDate,
        ...selectedCarryoverBills,
      ])
    : []
  const renewalsAmount = roundCurrencyAmount(renewals.reduce((sum, charge) => sum + charge.amount, 0))

  const rolloverAvailable = currentReview
    ? calculateRolloverAvailable(currentReview.leftover, roundCurrencyAmount(selectedCarryoverUniqueAmount + datedInNextAmount))
    : 0
  const rolloverAmount = applyRollover ? rolloverAvailable : 0
  const nextIncome = roundCurrencyAmount(Number(draft.income) + rolloverAmount)
  // Worked out the same way as starting the pay period, so money saved up for a bill is counted the same way.
  const startingLeftOver = hasValidDates && estimateLeftOver
    ? estimateLeftOver(
        { cadence: draft.cadence, income: nextIncome || 0, startDate: draft.startDate, endDate: draft.endDate },
        { generateRecurring: draft.generateRecurring, carryoverBills: selectedCarryoverBills, skipKeys: skippedKeys },
      )
    : roundCurrencyAmount((nextIncome || 0) - estimatedSafeToSpendImpact - movesByDateAmount - renewalsAmount - selectedCarryoverUniqueAmount)
  const hasRolloverAvailable = rolloverAvailable > 0
  const hasUnpaidBills = unpaidBills.length > 0
  const baseIncome = Number(draft.income)
  const archivedHistoryMessage = currentReview
    ? `${currentReview.periodLabel} will be saved to History exactly as it looks now, before the next pay period starts.`
    : 'The current pay period will be saved to History before the next one begins.'

  const carryoverModeSummary =
    carryoverMode === 'all'
      ? 'All unpaid bills will be copied into the next pay period.'
      : carryoverMode === 'choose'
        ? selectedCarryoverBills.length > 0
          ? `${selectedCarryoverBills.length} unpaid bill${selectedCarryoverBills.length === 1 ? '' : 's'} will be copied into the next pay period.`
          : 'No unpaid bills are selected to carry into the next pay period.'
        : 'No unpaid bills will be copied into the next pay period.'

  const lastStep = startPaycheckSteps.length - 1
  const step = startPaycheckSteps[stepIndex]

  // Each step starts at the top with the cursor on its title, so nothing is left scrolled away.
  useEffect(() => {
    if (!hasMovedStep.current) {
      hasMovedStep.current = true
      return
    }
    headingRef.current?.scrollIntoView?.({ block: 'start' })
    headingRef.current?.focus({ preventScroll: true })
  }, [stepIndex])

  function validateDraft() {
    const problem = startPaycheckDatesProblem(draft.income, draft.startDate, draft.endDate)
    setError(problem)
    return problem === ''
  }

  function goNext() {
    // The paycheck amount and dates are checked before moving past the first step.
    if (stepIndex === 0 && !validateDraft()) return
    setStepIndex((current) => Math.min(current + 1, lastStep))
  }

  function goBack() {
    setError('')
    setStepIndex((current) => Math.max(current - 1, 0))
  }

  function setCarryoverSelectionMode(nextMode: CarryoverMode) {
    setCarryoverMode(nextMode)
    if (nextMode === 'choose' && currentReview && selectedCarryoverBillIds.length === 0) {
      setSelectedCarryoverBillIds(offerToCarry.map((bill) => bill.id))
    }
  }

  function handleSubmit() {
    if (isSubmitting || !validateDraft()) {
      return
    }

    const nextBaseIncome = Number(draft.income)

    setIsSubmitting(true)
    const submitted = onSubmit(
      {
        cadence: draft.cadence,
        income: nextIncome,
        startDate: draft.startDate,
        endDate: draft.endDate,
        baseIncome: nextBaseIncome,
        rolloverAmount: rolloverAmount > 0 ? rolloverAmount : undefined,
        rolloverApplied: rolloverAmount > 0,
      },
      {
        generateRecurring: draft.generateRecurring,
        carryoverBills: selectedCarryoverBills,
        carryCategoryTargets: draft.carryCategoryTargets,
        skipKeys: skippedKeys,
      },
    )
    if (submitted === false) {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) {
    return null
  }

  const leftOverBox = (
    <div className="leftly-shell-faint px-3 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Money left over to start</p>
      <p className="mt-1 text-sm font-semibold text-white" data-testid="next-paycheck-left-over">
        {formatCurrency(startingLeftOver)}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-slate-300">
        {formatCurrency(nextIncome || 0)} in, minus what is ticked{selectedCarryoverUniqueAmount > 0 ? ', bills you carry over' : ''}
        {renewals.length > 0 ? ' and subscriptions' : ''}.
      </p>
    </div>
  )
  const nothingComingIn =
    comingInBills.length + fullPreview.setAsides.length + fullPreview.plannedExpenses.length === 0 && movesByDate.length === 0 && renewals.length === 0

  return (
    <section className="leftly-shell leftly-shell-accent overflow-x-clip p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-800/70 pb-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-white">Start new pay period</h3>
          <p className="mt-1 text-sm leading-6 text-slate-400">One small step at a time. Nothing changes until the last step.</p>
        </div>
        <button type="button" onClick={onClose} className="button-secondary shrink-0">
          Cancel
        </button>
      </div>

      <ol className="mt-3 flex gap-1.5" aria-label="Steps">
        {startPaycheckSteps.map((item, index) => (
          <li
            key={item.id}
            aria-current={index === stepIndex ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-full ${index <= stepIndex ? 'bg-cyan-400' : 'bg-slate-800'}`}
          >
            <span className="sr-only">{`Step ${index + 1}: ${item.title}`}</span>
          </li>
        ))}
      </ol>

      <form
        className="mt-4 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (stepIndex < lastStep) goNext()
        }}
      >
        <div className="grid gap-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            Step {stepIndex + 1} of {startPaycheckSteps.length}
          </p>
          <h4 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-white outline-none">
            {step.title}
          </h4>
        </div>

        {step.id === 'dates' ? (
          <div className="leftly-panel-section">
            <p className="leftly-panel-copy">
              {currentReview
                ? `${currentReview.periodLabel} will be saved to History exactly as it looks now. Set the income and dates for the next paycheck.`
                : 'Set the income and dates for the next paycheck.'}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Income amount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.income}
                  onChange={(event) => setDraft({ ...draft, income: event.target.value })}
                  placeholder="3200"
                />
              </Field>

              <Field label="Cadence">
                <select value={draft.cadence} onChange={(event) => setDraft({ ...draft, cadence: event.target.value as PayCadence })}>
                  {cadenceOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Start date">
                <input type="date" value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} />
              </Field>

              <Field label="End date">
                <input type="date" value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} />
              </Field>
            </div>
          </div>
        ) : null}

        {step.id === 'coming-in' ? (
          <div className="leftly-panel-section" aria-label="Coming in to this paycheck" role="group">
            <p className="leftly-panel-copy">
              {hasValidDates
                ? `Each repeating item lands here only when its date falls between ${formatDateLabel(draft.startDate)} and ${formatDateLabel(draft.endDate)}. One-time items never repeat. Untick anything you don't want added.`
                : 'Go back and set the dates to see what lands in this paycheck.'}
            </p>
            {hasValidDates ? (
              <div className="grid gap-3">
                <ComingInGroup title="Bills" items={comingInBills} isTicked={isTicked} onToggle={toggleItem} />
                <ComingInGroup title="Saving up each paycheck" items={fullPreview.setAsides} isTicked={isTicked} onToggle={toggleItem} />
                <ComingInGroup title="Planned spending" items={fullPreview.plannedExpenses} isTicked={isTicked} onToggle={toggleItem} />
                {movesByDate.length > 0 ? (
                  <ReadOnlyGroup
                    title="Already entered for these dates"
                    note="Unpaid bills already dated in this paycheck move with it."
                    rows={movesByDate.map((bill) => ({ key: bill.id, name: bill.name, date: bill.dueDate, amount: bill.amount }))}
                  />
                ) : null}
                {renewals.length > 0 ? (
                  <ReadOnlyGroup
                    title="Subscriptions renewing"
                    note="These come out automatically. Change them in Subscriptions."
                    rows={renewals.map((charge) => ({ key: `${charge.subscriptionId}:${charge.date}`, name: charge.name, date: charge.date, amount: charge.amount }))}
                  />
                ) : null}
                {nothingComingIn ? <EmptyNotice message="Nothing repeating lands in these dates. You can add bills and spending after you start." /> : null}
                {leftOverBox}
              </div>
            ) : null}
          </div>
        ) : null}

        {step.id === 'carry-over' ? (
          <div className="grid gap-4">
            {hasRolloverAvailable ? (
              <div className="leftly-shell-soft border-emerald-500/20 bg-emerald-500/10 p-4">
                <div className="grid gap-1">
                  <p className="leftly-panel-label text-emerald-200/80">Money left over from this paycheck</p>
                  <p className="text-sm font-semibold text-emerald-100">You can roll over {formatCurrency(rolloverAvailable)}</p>
                  <p className="text-sm leading-6 text-emerald-50/80">
                    If you roll it over, Leftly adds this amount to the next paycheck. If you skip it, the next paycheck starts with its income only.
                    {selectedCarryoverUniqueAmount > 0
                      ? ` This includes ${formatCurrency(selectedCarryoverUniqueAmount)} for the unpaid bills you are carrying over, because they count again next paycheck.`
                      : ''}
                  </p>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className={`leftly-selection-card ${!applyRollover ? 'leftly-selection-card-active' : ''}`}>
                    <input
                      type="radio"
                      name="rollover"
                      checked={!applyRollover}
                      onChange={() => setApplyRollover(false)}
                      className="mt-1 h-4 w-4 border-slate-700 text-cyan-400 focus:ring-cyan-400"
                    />
                    <span>
                      <span className="block font-semibold">No, start fresh</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-400">The next pay period starts with base income only.</span>
                    </span>
                  </label>

                  <label className={`leftly-selection-card ${applyRollover ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-50' : ''}`}>
                    <input
                      type="radio"
                      name="rollover"
                      checked={applyRollover}
                      onChange={() => setApplyRollover(true)}
                      className="mt-1 h-4 w-4 border-slate-700 text-cyan-400 focus:ring-cyan-400"
                    />
                    <span>
                      <span className="block font-semibold">Yes, add as rollover income</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-400">Adds {formatCurrency(rolloverAvailable)} to the next pay period total.</span>
                    </span>
                  </label>
                </div>

                <div className="mt-3 leftly-shell-faint px-3 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-200/80">Next income preview</p>
                  <p className="mt-1 text-sm font-semibold text-white">{formatCurrency(nextIncome || 0)}</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-300">
                    {rolloverAmount > 0
                      ? `${formatCurrency(baseIncome || 0)} base income + ${formatCurrency(rolloverAmount)} rollover`
                      : `${formatCurrency(baseIncome || 0)} base income only`}
                  </p>
                </div>
              </div>
            ) : (
              <EmptyNotice message="No leftover amount is available to roll into the next pay period." />
            )}

            {hasUnpaidBills ? (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
                <div className="grid gap-1">
                  <p className="leftly-panel-label text-amber-200/80">Unpaid bills</p>
                  <p className="text-sm font-semibold text-amber-100">
                    {unpaidBills.length} unpaid bill{unpaidBills.length === 1 ? '' : 's'} · {formatCurrency(unpaidBillsAmount)}
                  </p>
                  <p className="text-sm leading-6 text-amber-50/80">Copied bills stay unpaid and keep the existing carried-over metadata.</p>
                  <p className="text-[11px] leading-5 text-slate-300">{carryoverModeSummary}</p>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className={`leftly-selection-card ${carryoverMode === 'all' ? 'leftly-selection-card-active' : ''}`}>
                    <input
                      type="radio"
                      name="carryover"
                      checked={carryoverMode === 'all'}
                      onChange={() => setCarryoverSelectionMode('all')}
                      className="mt-1 h-4 w-4 border-slate-700 text-cyan-400 focus:ring-cyan-400"
                    />
                    <span>
                      <span className="block font-semibold">Carry all unpaid bills</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-400">Every unpaid bill is copied into the next pay period.</span>
                    </span>
                  </label>

                  <label className={`leftly-selection-card ${carryoverMode === 'choose' ? 'leftly-selection-card-active' : ''}`}>
                    <input
                      type="radio"
                      name="carryover"
                      checked={carryoverMode === 'choose'}
                      onChange={() => setCarryoverSelectionMode('choose')}
                      className="mt-1 h-4 w-4 border-slate-700 text-cyan-400 focus:ring-cyan-400"
                    />
                    <span>
                      <span className="block font-semibold">Choose bills</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-400">Select only the unpaid bills that should stay active.</span>
                    </span>
                  </label>

                  <label className={`leftly-selection-card ${carryoverMode === 'skip' ? 'leftly-selection-card-active' : ''}`}>
                    <input
                      type="radio"
                      name="carryover"
                      checked={carryoverMode === 'skip'}
                      onChange={() => setCarryoverSelectionMode('skip')}
                      className="mt-1 h-4 w-4 border-slate-700 text-cyan-400 focus:ring-cyan-400"
                    />
                    <span>
                      <span className="block font-semibold">Do not carry over</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-400">Leave unpaid bills in the archived period only.</span>
                    </span>
                  </label>
                </div>

                {carryoverMode === 'choose' ? (
                  <div className="mt-4 leftly-shell-soft p-3">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm font-semibold text-white">Select bills to carry over</p>
                      <p className="text-xs text-slate-400">
                        {selectedCarryoverBills.length} selected
                        {selectedCarryoverBills.length > 0 ? ` · ${formatCurrency(selectedCarryoverAmount)}` : ''}
                      </p>
                    </div>

                    <div className="mt-3 grid gap-2">
                      {unpaidBills.map((bill) => {
                        const checked = selectedCarryoverBillIds.includes(bill.id)
                        return (
                          <label key={bill.id} className={`leftly-selection-card ${checked ? 'leftly-selection-card-active' : ''}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                const nextChecked = event.target.checked
                                setSelectedCarryoverBillIds((current) => {
                                  if (nextChecked) {
                                    return current.includes(bill.id) ? current : [...current, bill.id]
                                  }

                                  return current.filter((id) => id !== bill.id)
                                })
                              }}
                              className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-white">{bill.name}</span>
                                {bill.source === 'recurring' ? (
                                  <span className="leftly-chip border-cyan-400/20 bg-cyan-400/10 px-2 py-0.5 text-[10px] text-cyan-100">
                                    Repeating items
                                  </span>
                                ) : null}
                              </span>
                              <span className="mt-1 block text-xs leading-5 text-slate-400">
                                {bill.category} · due {formatDateLabel(bill.dueDate)} · {formatCurrency(bill.amount)}
                              </span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyNotice message="No unpaid bills need a carryover decision for this closeout." />
            )}

            <label className="leftly-selection-card">
              <input
                type="checkbox"
                checked={draft.carryCategoryTargets}
                onChange={(event) => setDraft({ ...draft, carryCategoryTargets: event.target.checked })}
                className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
              />
              <span>
                <span className="block font-semibold">Carry category targets into the new pay period</span>
                <span className="mt-1 block text-sm leading-6 text-slate-400">
                  {categoryTargetCount > 0
                    ? `${categoryTargetCount} target${categoryTargetCount === 1 ? '' : 's'} will copy as planning amounts. Spending progress starts over with the new period.`
                    : 'No category targets are set yet.'}
                </span>
              </span>
            </label>

            <div className="leftly-shell-faint p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">History safety</p>
              <p className="mt-1 text-sm leading-6 text-slate-300">
                {archivedHistoryMessage} Archived unpaid bills stay archived exactly as they were, and any carried bills are copied forward as new unpaid items.
              </p>
            </div>
          </div>
        ) : null}

        {step.id === 'review' ? (
          <div className="grid gap-4">
            <div className="leftly-panel-section">
              <p className="leftly-panel-copy">
                This summary shows what will be saved, what will roll forward, and what the next pay period will start with.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <SummaryCard label="Closed period" value={currentReview?.periodLabel ?? 'Current period'} detail="Saved to History first" />
                <SummaryCard label="Next pay period" value={formatDateRangeLabel(draft.startDate, draft.endDate)} detail={draft.cadence} />
                <SummaryCard label="Base income" value={formatCurrency(baseIncome)} detail="Before rollover" />
                <SummaryCard label="Rollover" value={formatCurrency(rolloverAmount)} detail={rolloverAmount > 0 ? 'Added to next income' : 'Not applied'} />
                <SummaryCard label="Next income total" value={formatCurrency(nextIncome)} detail={rolloverAmount > 0 ? 'Base income + rollover' : 'Base income only'} />
                <SummaryCard label="Bills carried over" value={`${selectedCarryoverBills.length}`} detail={selectedCarryoverBills.length > 0 ? formatCurrency(selectedCarryoverAmount) : 'None selected'} />
                <SummaryCard label="Category targets" value={draft.carryCategoryTargets ? `${categoryTargetCount}` : '0'} detail={draft.carryCategoryTargets ? 'Copied as targets only' : 'Not copied'} />
                <SummaryCard label="Estimated bills" value={formatCurrency(recurringBillsAmount + selectedCarryoverUniqueAmount + movesByDateAmount)} detail="Repeating, carried and already-entered bills" />
                <SummaryCard label="Estimated expenses" value={formatCurrency(setAsidesAmount + plannedExpensesAmount)} detail="Repeating items expenses" />
              </div>
              <SummaryCard
                label="Repeating items coming in"
                value={`${preview.total} item${preview.total === 1 ? '' : 's'}`}
                detail={
                  draft.generateRecurring
                    ? `${preview.bills.length} bill${preview.bills.length === 1 ? '' : 's'}, ${preview.setAsides.length} saving up, ${preview.plannedExpenses.length} planned spending · ${formatCurrency(estimatedSafeToSpendImpact)}`
                    : 'Repeating items are off for this pay period.'
                }
              />
              {leftOverBox}
            </div>

            <div className="leftly-shell-soft p-4">
              <p className="text-sm font-semibold text-white">After you confirm</p>
              <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-300">
                <li>Leftly saves the current pay period to History before opening the new one.</li>
                <li>{rolloverAmount > 0 ? `${formatCurrency(rolloverAmount)} is added to the new pay period income.` : 'No rollover is applied to the new pay period income.'}</li>
                <li>{carryoverModeSummary}</li>
                <li>{draft.carryCategoryTargets ? 'Category target amounts copy forward; progress starts with new-period expenses.' : 'Category targets will be cleared for the new pay period.'}</li>
                <li>You can go Back to change anything or Cancel to leave without changing data.</li>
              </ul>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="leftly-banner-danger" role="alert">
            {error}
          </p>
        ) : null}

        <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
          <div className="leftly-action-grid">
            {stepIndex > 0 ? (
              <button type="button" onClick={goBack} disabled={isSubmitting} className={`${buttonStyles.secondary} w-full sm:w-auto`}>
                Back
              </button>
            ) : null}
            {stepIndex < lastStep ? (
              <button type="button" onClick={goNext} className={`${buttonStyles.primary} w-full sm:w-auto`}>
                Next
              </button>
            ) : (
              <button type="button" onClick={() => handleSubmit()} disabled={isSubmitting} className={`${buttonStyles.primary} w-full sm:w-auto`}>
                {isSubmitting ? 'Starting pay period…' : 'Start new pay period'}
              </button>
            )}
          </div>
        </div>
      </form>
    </section>
  )
}

function EmptyNotice({ message }: { message: string }) {
  return (
    <div className="leftly-empty">
      <p className="text-sm font-medium text-white">{message}</p>
    </div>
  )
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="leftly-shell-soft px-4 py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <div className="mt-2 grid gap-1">
        <p className="text-sm font-semibold tracking-[-0.02em] text-white sm:text-[0.96rem]">{value}</p>
        {detail ? <p className="text-xs leading-5 text-slate-400">{detail}</p> : null}
      </div>
    </div>
  )
}
function ComingInGroup({
  title,
  items,
  isTicked,
  onToggle,
}: {
  title: string
  items: RecurringPreviewItem[]
  isTicked: (item: RecurringPreviewItem) => boolean
  onToggle: (item: RecurringPreviewItem) => void
}) {
  if (items.length === 0) return null
  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{title}</p>
      {items.map((item) => {
        const checked = isTicked(item)
        return (
          <label key={previewItemKey(item)} className={`leftly-selection-card ${checked ? 'leftly-selection-card-active' : ''}`}>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggle(item)}
              aria-label={`Add ${item.name}`}
              className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 break-words font-semibold text-white">{item.name}</span>
                <span className="shrink-0 font-semibold text-white">{formatCurrency(item.amount)}</span>
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-400">
                {item.isSetAside ? 'Saved toward the bill every paycheck' : `${item.kind === 'bill' ? 'Due ' : ''}${formatDateLabel(item.dateLabel)} · ${item.scheduleLabel}`}
              </span>
            </span>
          </label>
        )
      })}
    </div>
  )
}

function ReadOnlyGroup({ title, note, rows }: { title: string; note: string; rows: Array<{ key: string; name: string; date: string; amount: number }> }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{title}</p>
      <p className="text-xs leading-5 text-slate-400">{note}</p>
      {rows.map((row) => (
        <div key={row.key} className="leftly-shell-soft flex items-baseline justify-between gap-2 px-3 py-2.5">
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold text-white">{row.name}</span>
            <span className="block text-xs text-slate-400">{formatDateLabel(row.date)}</span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(row.amount)}</span>
        </div>
      ))}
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

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}
