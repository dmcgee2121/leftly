import { useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { FALLBACK_CATEGORY } from '../lib/categories'
import type { BudgetCategory, PayCadence, RecurringFrequency, RecurringItemTemplate, RecurringScheduleType } from '../types/budget'
import { suggestedSetAside } from '../lib/setAside'
import { estimateBillAmount } from '../lib/variableBills'
import {
  MAIN_BILL_PLAN,
  alignIsoDateToWeekdayOnOrAfter,
  formatRecurringScheduleLabel,
  formatWeekday,
  normalizeRecurringPlanName,
  formatRecurringGroupLabel,
  normalizeRecurringScheduleType,
  normalizeRecurringWeekday,
} from '../lib/recurring'
import { localToday } from '../lib/accounts'
import { AppOverlay } from './AppOverlay'
import { ItemRow } from './ItemRow'
import { Field } from './ui'

const buttonStyles = {
  primary: 'button-primary',
  secondary: 'button-secondary',
  danger: 'button-danger',
}

type RecurringDraft = {
  name: string
  amount: string
  category: RecurringItemTemplate['category']
  kind: RecurringItemTemplate['kind']
  planName: string
  /** How often it repeats. Includes "every pay period" and "one-time", which items made in setup can already use. */
  scheduleType: RecurringFrequency
  dayOfWeek: string
  dueDay: string
  anchorDate: string
  setAsideEnabled: boolean
  setAsideAmount: string
  /** Power, water: the amount changes each time (LFT-057). */
  amountVaries: boolean
}

type BulkRecurringDraft = {
  name: string
  amount: string
  category: RecurringItemTemplate['category']
  frequency: 'monthly'
  dueDay: string
}

const scheduleTypeLabels: Record<RecurringFrequency, string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  'every-pay-period': 'Every paycheck (a share, like $525 of rent)',
  'one-time': 'One-time (a single date)',
}

const weekdayOptions: Array<{ value: number; label: string }> = Array.from({ length: 7 }, (_, index) => ({
  value: index,
  label: formatWeekday(index),
}))

function createBulkRows(): BulkRecurringDraft[] {
  return Array.from({ length: 3 }, () => ({
    name: '',
    amount: '',
    category: FALLBACK_CATEGORY,
    frequency: 'monthly',
    dueDay: '',
  }))
}

export function RecurringSection({
  categories,
  templates,
  onAddTemplate,
  onAddTemplates,
  onUpdateTemplate,
  onDeleteTemplate,
  payCadence = null,
  openTemplateId = null,
  newItemRequest = 0,
  onFormClosed,
}: {
  categories: BudgetCategory[]
  /** How often the person is paid, for the suggested set-aside amount. */
  payCadence?: PayCadence | null
  templates: RecurringItemTemplate[]
  /** Open this repeating item for editing as soon as the screen shows (from a Money Out line). */
  openTemplateId?: string | null
  /** Money Out asked for a blank add form (a number that goes up with each request, 0 for none). */
  newItemRequest?: number
  /** The edit form was closed or saved. */
  onFormClosed?: () => void
  onAddTemplate: (template: RecurringItemTemplate) => void
  /** Several at once (Add multiple bills), so they all reach the pay period together. */
  onAddTemplates?: (templates: RecurringItemTemplate[]) => void
  onUpdateTemplate: (template: RecurringItemTemplate) => void
  onDeleteTemplate: (template: RecurringItemTemplate) => void
}) {
  const [draft, setDraft] = useState<RecurringDraft>({
    name: '',
    amount: '',
    category: FALLBACK_CATEGORY,
    kind: 'bill',
    planName: MAIN_BILL_PLAN,
    scheduleType: 'monthly',
    dayOfWeek: '',
    dueDay: '',
    anchorDate: '',
    setAsideEnabled: false,
    setAsideAmount: '',
    amountVaries: false,
  })
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [cameFromMoneyOut, setCameFromMoneyOut] = useState(false)
  const [handledOpenId, setHandledOpenId] = useState<string | null>(null)
  const [handledNewRequest, setHandledNewRequest] = useState(0)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isBulkOpen, setIsBulkOpen] = useState(false)
  const [bulkRows, setBulkRows] = useState<BulkRecurringDraft[]>(() => createBulkRows())
  const [bulkError, setBulkError] = useState('')
  const [bulkSuccess, setBulkSuccess] = useState('')
  const [bulkReminder, setBulkReminder] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'set-asides'>('all')
  const [planFilter, setPlanFilter] = useState<string>('all')

  const sortedTemplates = useMemo(
    () => [...templates].sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.createdAt.localeCompare(a.createdAt)),
    [templates],
  )

  const recurringSummary = useMemo(() => {
    const activeTemplates = templates.filter((template) => template.isActive)
    const inactiveTemplates = templates.filter((template) => !template.isActive)
    const setAsideTemplates = templates.filter((template) => template.kind === 'bill' && template.setAsideEnabled && (template.setAsideAmount ?? 0) > 0)

    return {
      activeMonthlyEstimate: activeTemplates.reduce((sum, template) => sum + (template.kind === 'bill' ? template.amount : 0), 0),
      activeCount: activeTemplates.length,
      inactiveCount: inactiveTemplates.length,
      setAsideCount: setAsideTemplates.length,
    }
  }, [templates])

  const planNames = useMemo(() => {
    const names = new Set<string>([MAIN_BILL_PLAN])
    for (const template of templates) {
      names.add(normalizeRecurringPlanName(template.planName))
    }

    return [...names].sort((a, b) => {
      if (a === MAIN_BILL_PLAN) {
        return -1
      }
      if (b === MAIN_BILL_PLAN) {
        return 1
      }
      return a.localeCompare(b)
    })
  }, [templates])

  // Groups are only shown once someone actually has more than the default one (older data or backups may).
  const hasCustomGroups = planNames.length > 1
  // Ignore a chosen group that is hidden or no longer exists, so items never vanish behind a filter nobody can see.
  const activePlanFilter = hasCustomGroups && planNames.includes(planFilter) ? planFilter : 'all'

  const filteredTemplates = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return sortedTemplates.filter((template) => {
      const categoryLabel = template.category || 'Other'
      const scheduleLabel = formatRecurringScheduleLabel(template)
      const templatePlanName = normalizeRecurringPlanName(template.planName)
      const matchesSearch =
        query === '' ||
        template.name.toLowerCase().includes(query) ||
        categoryLabel.toLowerCase().includes(query) ||
        scheduleLabel.toLowerCase().includes(query) ||
        templatePlanName.toLowerCase().includes(query)
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && template.isActive) ||
        (statusFilter === 'inactive' && !template.isActive) ||
        (statusFilter === 'set-asides' && template.kind === 'bill' && template.setAsideEnabled && (template.setAsideAmount ?? 0) > 0)

      const matchesPlan = activePlanFilter === 'all' || templatePlanName === activePlanFilter

      return matchesSearch && matchesStatus && matchesPlan
    })
  }, [activePlanFilter, searchQuery, sortedTemplates, statusFilter])

  const groupedTemplates = useMemo(() => {
    const order = [...categories, 'Other']
    const buckets = new Map<string, RecurringItemTemplate[]>()

    for (const category of order) {
      buckets.set(category, [])
    }

    for (const template of filteredTemplates) {
      const category = template.category || FALLBACK_CATEGORY
      const bucket = buckets.get(category) ?? []
      bucket.push(template)
      buckets.set(category, bucket)
    }

    return order
      .map((category) => ({ category, items: buckets.get(category) ?? [] }))
      .filter((group) => group.items.length > 0)
  }, [categories, filteredTemplates])

  function resetForm() {
    if (cameFromMoneyOut) {
      setCameFromMoneyOut(false)
      onFormClosed?.()
    }
    setIsFormOpen(false)
    setEditingTemplateId(null)
    setDraft({
      name: '',
      amount: '',
      category: FALLBACK_CATEGORY,
      kind: 'bill',
      planName: MAIN_BILL_PLAN,
      scheduleType: 'monthly',
      dayOfWeek: '',
      dueDay: '',
      anchorDate: '',
      setAsideEnabled: false,
      setAsideAmount: '',
      amountVaries: false,
    })
    setError('')
  }

  function openNewForm() {
    resetForm()
    setIsFormOpen(true)
  }

  function closeBulkPanel() {
    setIsBulkOpen(false)
    setBulkError('')
    setBulkRows(createBulkRows())
  }

  function openBulkPanel() {
    setIsBulkOpen(true)
    setBulkError('')
    setBulkSuccess('')
    setBulkReminder(false)
  }

  function addBulkRow() {
    setBulkRows((current) => [
      ...current,
      {
        name: '',
        amount: '',
        category: FALLBACK_CATEGORY,
        frequency: 'monthly',
        dueDay: '',
      },
    ])
  }

  function updateBulkRow(index: number, patch: Partial<BulkRecurringDraft>) {
    setBulkRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)))
  }

  function startEdit(template: RecurringItemTemplate) {
    const scheduleType: RecurringFrequency =
      template.frequency === 'one-time' || template.frequency === 'every-pay-period'
        ? template.frequency
        : normalizeRecurringScheduleType(template)
    const weekday =
      normalizeRecurringWeekday(template.dayOfWeek) ?? (template.anchorDate ? new Date(`${template.anchorDate}T00:00:00`).getDay() : undefined)
    setEditingTemplateId(template.id)
    setDraft({
      name: template.name,
      amount: String(template.amount),
      category: template.category,
      kind: template.kind,
      planName: normalizeRecurringPlanName(template.planName),
      scheduleType,
      dayOfWeek: weekday === undefined ? '' : String(weekday),
      dueDay: template.dueDay ? String(template.dueDay) : '',
      anchorDate: template.anchorDate ?? '',
      setAsideEnabled: Boolean(template.setAsideEnabled),
      setAsideAmount: template.setAsideAmount ? String(template.setAsideAmount) : '',
      amountVaries: Boolean(template.amountVaries),
    })
    setError('')
    setIsFormOpen(true)
  }

  // Opened from a Money Out line: show that repeating item's edit form right away (once per request).
  if (openTemplateId && openTemplateId !== handledOpenId) {
    setHandledOpenId(openTemplateId)
    const template = templates.find((item) => item.id === openTemplateId)
    if (template) {
      setCameFromMoneyOut(true)
      startEdit(template)
    }
  }

  // Opened from Money Out's "Add repeating bill": show the blank add form right away (once per request).
  if (newItemRequest && newItemRequest !== handledNewRequest) {
    setHandledNewRequest(newItemRequest)
    openNewForm()
    setCameFromMoneyOut(true)
  }

  const editingTemplate = editingTemplateId ? templates.find((template) => template.id === editingTemplateId) ?? null : null
  const suggestion = suggestedSetAside(Number(draft.amount), draft.scheduleType, payCadence)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const amount = Number(draft.amount)
    const parsedSetAsideAmount = draft.setAsideAmount.trim() === '' ? undefined : Number(draft.setAsideAmount)
    const setAsideAmount = Number.isFinite(parsedSetAsideAmount) ? parsedSetAsideAmount : undefined
    if (!draft.name.trim()) {
      setError('Repeating item name is required.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Amount must be greater than 0.')
      return
    }
    if (draft.kind === 'bill' && draft.setAsideEnabled && (!Number.isFinite(setAsideAmount) || (setAsideAmount ?? 0) <= 0)) {
      setError('Enter how much to set aside from each paycheck, or turn saving up off.')
      return
    }
    if (draft.scheduleType === 'monthly' && (!draft.dueDay || Number(draft.dueDay) < 1 || Number(draft.dueDay) > 31)) {
      setError('Monthly items need a due day between 1 and 31.')
      return
    }
    if (draft.scheduleType === 'weekly' && !draft.dayOfWeek) {
      setError('Weekly items need a day of week.')
      return
    }
    if (draft.scheduleType === 'one-time' && !draft.anchorDate) {
      setError('One-time items need a date.')
      return
    }
    if (draft.scheduleType === 'biweekly') {
      if (!draft.dayOfWeek) {
        setError('Biweekly items need a day of week.')
        return
      }
      if (!draft.anchorDate) {
        setError('Biweekly items need an anchor date.')
        return
      }
    }

    const parsedDayOfWeek = draft.dayOfWeek === '' ? undefined : Number(draft.dayOfWeek)
    if (draft.scheduleType === 'biweekly' && draft.anchorDate && parsedDayOfWeek !== undefined) {
      const anchoredWeekday = new Date(`${draft.anchorDate}T00:00:00`).getDay()
      if (anchoredWeekday !== parsedDayOfWeek) {
        setError('Biweekly anchor date must match the selected day of week.')
        return
      }
    }

    if (draft.scheduleType === 'weekly' && draft.dayOfWeek === '') {
      setError('Weekly items need a day of week.')
      return
    }

    const isRepeatingOnADay = draft.scheduleType === 'monthly' || draft.scheduleType === 'weekly' || draft.scheduleType === 'biweekly'
    const nextTemplate: RecurringItemTemplate = {
      id: editingTemplateId ?? crypto.randomUUID(),
      name: draft.name.trim(),
      amount,
      category: draft.category,
      kind: draft.kind,
      planName: normalizeRecurringPlanName(draft.planName),
      scheduleType: isRepeatingOnADay ? (draft.scheduleType as RecurringScheduleType) : undefined,
      frequency: draft.scheduleType,
      dueDay: draft.scheduleType === 'monthly' ? Number(draft.dueDay) : undefined,
      dayOfWeek: draft.scheduleType === 'weekly' || draft.scheduleType === 'biweekly' ? parsedDayOfWeek : undefined,
      anchorDate: draft.scheduleType === 'biweekly' || draft.scheduleType === 'one-time' ? draft.anchorDate : undefined,
      setAsideEnabled: draft.kind === 'bill' ? draft.setAsideEnabled : undefined,
      setAsideAmount: draft.kind === 'bill' ? setAsideAmount : undefined,
      // Money already saved stays with the bill when it is edited.
      setAsideSaved: draft.kind === 'bill' ? editingTemplate?.setAsideSaved : undefined,
      amountVaries: draft.kind === 'bill' && draft.amountVaries ? true : undefined,
      // Real amounts learned so far stay with the bill; they are cleared if it no longer changes.
      recentAmounts: draft.kind === 'bill' && draft.amountVaries ? editingTemplate?.recentAmounts : undefined,
      isActive: editingTemplateId
        ? templates.find((template) => template.id === editingTemplateId)?.isActive ?? true
        : true,
      createdAt: editingTemplateId
        ? templates.find((template) => template.id === editingTemplateId)?.createdAt ?? new Date().toISOString()
        : new Date().toISOString(),
    }

    if (editingTemplateId) {
      onUpdateTemplate(nextTemplate)
    } else {
      onAddTemplate(nextTemplate)
    }

    resetForm()
  }

  function handleBulkSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBulkError('')
    setBulkSuccess('')

    const nextTemplates: RecurringItemTemplate[] = []

    for (let index = 0; index < bulkRows.length; index += 1) {
      const row = bulkRows[index]
      const name = row.name.trim()
      const amount = Number(row.amount)
      const dueDay = row.dueDay.trim()
      const hasContent = name !== '' || row.amount.trim() !== '' || dueDay !== ''

      if (!hasContent) {
        continue
      }

      if (!name) {
        setBulkError(`Row ${index + 1} needs a bill name.`)
        return
      }

      if (!Number.isFinite(amount) || amount <= 0) {
        setBulkError(`Row ${index + 1} needs an amount greater than 0.`)
        return
      }

      if (row.frequency !== 'monthly') {
        setBulkError(`Row ${index + 1} must use Monthly frequency for bulk bills.`)
        return
      }

      if (!dueDay || Number(dueDay) < 1 || Number(dueDay) > 31) {
        setBulkError(`Row ${index + 1} needs a due day between 1 and 31.`)
        return
      }

      nextTemplates.push({
        id: crypto.randomUUID(),
        name,
        amount,
        category: row.category,
        kind: 'bill',
        planName: MAIN_BILL_PLAN,
        frequency: 'monthly',
        dueDay: Number(dueDay),
        anchorDate: undefined,
        setAsideEnabled: false,
        setAsideAmount: undefined,
        isActive: true,
        createdAt: new Date().toISOString(),
      })
    }

    if (nextTemplates.length === 0) {
      setBulkError('Add at least one complete bill row.')
      return
    }

    if (onAddTemplates) onAddTemplates(nextTemplates)
    else nextTemplates.forEach((template) => onAddTemplate(template))
    setBulkSuccess(`${nextTemplates.length} bills added to Repeating items.`)
    setBulkReminder(true)
    setIsBulkOpen(false)
    setBulkRows(createBulkRows())
    setBulkError('')
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Active monthly estimate</p>
          <p className="mt-2 text-xl font-semibold text-white">{formatCurrency(recurringSummary.activeMonthlyEstimate)}</p>
        </div>
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Active items</p>
          <p className="mt-2 text-xl font-semibold text-white">{recurringSummary.activeCount}</p>
        </div>
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Inactive items</p>
          <p className="mt-2 text-xl font-semibold text-white">{recurringSummary.inactiveCount}</p>
        </div>
        <div className="leftly-shell-soft p-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-500">Set-asides</p>
          <p className="mt-2 text-xl font-semibold text-white">{recurringSummary.setAsideCount}</p>
        </div>
      </div>

      <div className="leftly-shell grid gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Repeating items manager</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Save recurring bills and planned items here. Anything due in your current pay period is added to it right away.
            </p>
          </div>
          <div className="grid gap-2 sm:flex sm:shrink-0">
            <button type="button" onClick={openNewForm} className={buttonStyles.primary + ' w-full sm:w-auto'}>
              Add Repeating item
            </button>
            <button type="button" onClick={openBulkPanel} className={buttonStyles.secondary + ' w-full sm:w-auto'}>
              Add multiple bills
            </button>
          </div>
        </div>

        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:items-end">
            {hasCustomGroups ? (
              <Field label="Group">
                <select value={activePlanFilter} onChange={(event) => setPlanFilter(event.target.value)}>
                  <option value="all">All groups</option>
                  {planNames.map((planName) => (
                    <option key={planName} value={planName}>
                      {formatRecurringGroupLabel(planName)}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Search">
              <input autoComplete="off"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search repeating items"
              />
            </Field>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 pr-1 no-scrollbar lg:flex-wrap lg:overflow-visible lg:pb-0 lg:pr-0">
            {[
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'inactive', label: 'Inactive' },
              { key: 'set-asides', label: 'Set-asides' },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStatusFilter(chip.key as typeof statusFilter)}
                aria-pressed={statusFilter === chip.key}
                className={`min-h-11 shrink-0 rounded-full border px-3.5 py-2.5 text-xs font-semibold transition ${
                  statusFilter === chip.key
                    ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100'
                    : 'border-slate-700/90 bg-slate-900/75 text-slate-400 hover:border-slate-600 hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <p className="text-sm leading-6 text-slate-400">
            Showing: <span className="font-medium text-white">{activePlanFilter === 'all' ? 'All groups' : formatRecurringGroupLabel(activePlanFilter)}</span>
          </p>
        </div>
      </div>

      {bulkSuccess ? (
        <p className="leftly-banner-success" role="status">
          {bulkSuccess}
        </p>
      ) : null}

      {bulkReminder ? (
        <p className="rounded-[1.1rem] border border-cyan-400/20 bg-cyan-400/10 px-4 py-3 text-sm text-cyan-100">
          Want these included in your current pay period? Use Apply repeating items to this pay period.
        </p>
      ) : null}

      <AppOverlay
        id="leftly-repeating-bulk-overlay"
        isOpen={isBulkOpen}
        title="Add multiple bills"
        description="Add several monthly bills at once. Blank rows are ignored."
        desktopPresentation="dialog"
        closeLabel="Close Add multiple bills"
        onClose={closeBulkPanel}
      >
          <form className="grid gap-4" onSubmit={handleBulkSave}>
            <div className="grid gap-3">
              {bulkRows.map((row, index) => (
                <div key={index} className="leftly-shell-soft p-3 sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-white">Row {index + 1}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setBulkRows((current) => current.filter((_, rowIndex) => rowIndex !== index))
                      }
                      className="button-secondary !min-h-0 !px-3 !py-2 !text-xs"
                      disabled={bulkRows.length <= 1}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Name">
                      <input autoComplete="off"
                        value={row.name}
                        onChange={(event) => updateBulkRow(index, { name: event.target.value })}
                        placeholder="Rent"
                      />
                    </Field>
                    <Field label="Amount">
                      <input inputMode="decimal" autoComplete="off" enterKeyHint="done"
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.amount}
                        onChange={(event) => updateBulkRow(index, { amount: event.target.value })}
                        placeholder="1200"
                      />
                    </Field>
                    <Field label="Category">
                      <select
                        value={row.category}
                        onChange={(event) => updateBulkRow(index, { category: event.target.value as RecurringItemTemplate['category'] })}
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
                        value={row.frequency}
                        onChange={(event) => updateBulkRow(index, { frequency: event.target.value as 'monthly' })}
                      >
                        <option value="monthly">Monthly</option>
                      </select>
                    </Field>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Due day">
                      <input inputMode="numeric" autoComplete="off" enterKeyHint="done"
                        type="number"
                        min="1"
                        max="31"
                        step="1"
                        value={row.dueDay}
                        onChange={(event) => updateBulkRow(index, { dueDay: event.target.value })}
                        placeholder="1"
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>

            {bulkError ? (
              <p className="leftly-banner-danger" role="alert">
                {bulkError}
              </p>
            ) : null}

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button type="button" onClick={addBulkRow} className={buttonStyles.secondary + ' w-full sm:w-auto'}>
                Add another row
              </button>
              <button type="submit" className={buttonStyles.primary + ' w-full sm:w-auto'}>
                Save bills
              </button>
              <button type="button" onClick={closeBulkPanel} className={buttonStyles.secondary + ' w-full sm:w-auto'}>
                Cancel
              </button>
            </div>
          </form>
      </AppOverlay>

      <AppOverlay
        id="leftly-repeating-item-overlay"
        isOpen={isFormOpen}
        title={editingTemplateId ? 'Edit Repeating item' : 'Add Repeating item'}
        description="Saved bills and planned items that Leftly can add to each new pay period."
        desktopPresentation="dialog"
        closeLabel="Close Repeating item"
        onClose={resetForm}
      >
          <form id="repeating-item-form" className="grid gap-4" onSubmit={handleSubmit}>
          <Field label="Name" required error={error ? 'repeating-item-error' : undefined}>
            <input autoComplete="off"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              placeholder="Rent"
            />
          </Field>

          <Field label={draft.kind === 'bill' && draft.amountVaries ? 'Usual amount' : 'Amount'}>
            <input inputMode="decimal" autoComplete="off" enterKeyHint="done"
              type="number"
              min="0"
              step="0.01"
              value={draft.amount}
              onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
              placeholder="1200"
            />
          </Field>

          {draft.kind === 'bill' ? (
            <label className="flex items-start gap-3 text-sm text-slate-200 sm:col-span-2">
              <input
                type="checkbox"
                checked={draft.amountVaries}
                onChange={(event) => setDraft({ ...draft, amountVaries: event.target.checked })}
                className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
              />
              <span>
                <span className="block font-semibold">Amount changes each time</span>
                <span className="mt-1 block text-sm leading-6 text-slate-400">
                  For bills like power or water. Leftly adds it with an estimate (the average of your last 3 bills, or the usual amount until then) and asks for the real amount when you mark it paid.
                </span>
                {draft.amountVaries && editingTemplate && (editingTemplate.recentAmounts?.length ?? 0) > 0 ? (
                  <span className="mt-1 block text-sm text-emerald-200">
                    Next estimate: {formatCurrency(estimateBillAmount({ ...editingTemplate, amountVaries: true }))} (from {editingTemplate.recentAmounts?.length} recent bill{editingTemplate.recentAmounts?.length === 1 ? '' : 's'})
                  </span>
                ) : null}
              </span>
            </label>
          ) : null}

          <Field label="Kind">
            <select
              value={draft.kind}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  kind: event.target.value as RecurringItemTemplate['kind'],
                  setAsideEnabled: event.target.value === 'bill' ? draft.setAsideEnabled : false,
                })
              }
            >
              <option value="bill">Bill</option>
              <option value="planned-expense">Planned spending</option>
            </select>
          </Field>

          <Field label="Category">
            <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as RecurringItemTemplate['category'] })}>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </Field>

          {hasCustomGroups || (draft.planName.trim() !== '' && draft.planName.trim() !== MAIN_BILL_PLAN) ? (
            <Field label="Group name">
              <input autoComplete="off"
                list="repeating-group-names"
                value={draft.planName}
                onChange={(event) => setDraft({ ...draft, planName: event.target.value })}
                placeholder="Main list"
              />
            </Field>
          ) : null}

          <Field label="Schedule">
            <select
              value={draft.scheduleType}
              onChange={(event) => {
                const nextScheduleType = event.target.value as RecurringFrequency
                setDraft((current) => {
                  const usesWeekday = nextScheduleType === 'weekly' || nextScheduleType === 'biweekly'
                  const currentDayOfWeek = current.dayOfWeek === '' ? String(new Date().getDay()) : current.dayOfWeek
                  const currentAnchorDate = current.anchorDate || localToday()
                  return {
                    ...current,
                    scheduleType: nextScheduleType,
                    dayOfWeek: usesWeekday ? currentDayOfWeek : '',
                    dueDay: nextScheduleType === 'monthly' ? current.dueDay || '1' : '',
                    anchorDate: nextScheduleType === 'biweekly' || nextScheduleType === 'one-time' ? currentAnchorDate : '',
                  }
                })
              }}
            >
              {Object.entries(scheduleTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>

          {draft.scheduleType === 'monthly' ? (
            <Field label="Due day">
              <input inputMode="numeric" autoComplete="off" enterKeyHint="done"
                type="number"
                min="1"
                max="31"
                step="1"
                value={draft.dueDay}
                onChange={(event) => setDraft({ ...draft, dueDay: event.target.value })}
                placeholder="1"
              />
            </Field>
          ) : null}

          {draft.scheduleType === 'weekly' || draft.scheduleType === 'biweekly' ? (
            <Field label="Day of week">
              <select
                value={draft.dayOfWeek}
                onChange={(event) =>
                  setDraft((current) => {
                    const nextDayOfWeek = event.target.value
                    if (current.scheduleType === 'biweekly' && current.anchorDate && nextDayOfWeek !== '') {
                      return {
                        ...current,
                        dayOfWeek: nextDayOfWeek,
                        anchorDate: alignIsoDateToWeekdayOnOrAfter(current.anchorDate, Number(nextDayOfWeek)),
                      }
                    }

                    return { ...current, dayOfWeek: nextDayOfWeek }
                  })
                }
              >
                <option value="">Select day</option>
                {weekdayOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          {draft.scheduleType === 'biweekly' ? (
            <Field label="Anchor date">
              <input
                type="date"
                value={draft.anchorDate}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    anchorDate: event.target.value,
                    dayOfWeek: event.target.value ? String(new Date(`${event.target.value}T00:00:00`).getDay()) : current.dayOfWeek,
                  }))
                }
              />
            </Field>
          ) : null}

          {draft.scheduleType === 'one-time' ? (
            <Field label="Date">
              <input type="date" value={draft.anchorDate} onChange={(event) => setDraft((current) => ({ ...current, anchorDate: event.target.value }))} />
            </Field>
          ) : null}

          {draft.kind === 'bill' ? (
            <div className="grid gap-3 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-4">
              <label className="flex items-start gap-3 text-sm text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.setAsideEnabled}
                  onChange={(event) => {
                    const enabled = event.target.checked
                    setDraft((current) => ({
                      ...current,
                      setAsideEnabled: enabled,
                      setAsideAmount: enabled && !current.setAsideAmount && suggestion ? suggestion.toFixed(2) : current.setAsideAmount,
                    }))
                  }}
                  className="mt-1 h-4 w-4 rounded border-slate-700 text-cyan-400 focus:ring-cyan-400"
                />
                <span>
                  <span className="block font-semibold">Save up for this bill each paycheck</span>
                  <span className="mt-1 block text-sm leading-6 text-slate-400">
                    Leftly sets a little aside from every paycheck and pays the bill from it when it is due, so the whole bill never lands on one paycheck.
                  </span>
                </span>
              </label>

              {draft.setAsideEnabled ? (
                <>
                  <Field label="Amount from each paycheck">
                    <input autoComplete="off" enterKeyHint="done"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={draft.setAsideAmount}
                      onChange={(event) => setDraft({ ...draft, setAsideAmount: event.target.value })}
                      placeholder={suggestion ? suggestion.toFixed(2) : '600'}
                    />
                  </Field>
                  {suggestion ? (
                    <p className="text-sm leading-6 text-slate-400">
                      To cover {formatCurrency(Number(draft.amount))} {scheduleTypeLabels[draft.scheduleType].toLowerCase()} on a {payCadence} paycheck, set aside about{' '}
                      <button
                        type="button"
                        className="font-semibold text-cyan-300 underline underline-offset-2"
                        onClick={() => setDraft((current) => ({ ...current, setAsideAmount: suggestion.toFixed(2) }))}
                      >
                        {formatCurrency(suggestion)}
                      </button>{' '}
                      each paycheck.
                    </p>
                  ) : null}
                  {editingTemplate && (editingTemplate.setAsideSaved ?? 0) > 0 ? (
                    <p className="text-sm leading-6 text-emerald-200">Saved so far from earlier paychecks: {formatCurrency(editingTemplate.setAsideSaved ?? 0)}</p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p id="repeating-item-error" className="leftly-banner-danger" role="alert">
              {error}
            </p>
          ) : null}

          {editingTemplate ? (
            <div className="flex flex-wrap gap-3 border-t border-slate-800/70 pt-4">
              <button
                type="button"
                onClick={() => {
                  onUpdateTemplate({ ...editingTemplate, isActive: !editingTemplate.isActive })
                  resetForm()
                }}
                className={buttonStyles.secondary}
              >
                {editingTemplate.isActive ? 'Deactivate' : 'Reactivate'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTemplate(editingTemplate)
                  resetForm()
                }}
                className={buttonStyles.danger}
              >
                Delete
              </button>
            </div>
          ) : null}
          <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
            <div className="leftly-action-grid">
              <button type="button" onClick={resetForm} className={buttonStyles.secondary + ' w-full sm:w-auto'}>
                Cancel
              </button>
              <button type="submit" className={buttonStyles.primary + ' w-full sm:w-auto'}>
                {editingTemplateId ? 'Save changes' : 'Save Repeating item'}
              </button>
            </div>
          </div>
          </form>
          <datalist id="repeating-group-names">
            {planNames.filter((planName) => planName !== MAIN_BILL_PLAN).map((planName) => (
              <option key={planName} value={planName} />
            ))}
          </datalist>
      </AppOverlay>

      <div className="grid gap-5">

        <Panel
          title="Saved Repeating items"
          action={`${filteredTemplates.length} shown`}
          helper="Tap an item to edit, deactivate or delete it."
        >
          {templates.length === 0 ? (
            <EmptyState
              title="No regular bills yet"
              text="Add a regular bill once and Leftly can bring it into future paychecks."
              actionLabel="Add Repeating item"
              onAction={openNewForm}
            />
          ) : filteredTemplates.length === 0 ? (
            <EmptyState
              title="No Repeating items match this filter"
              text="Clear the search or reset the chips to show your saved items again."
              actionLabel="Clear filters"
              onAction={() => {
                setSearchQuery('')
                setStatusFilter('all')
                setPlanFilter('all')
              }}
            />
          ) : (
            <div className="grid gap-4">
              {groupedTemplates.map((group) => (
                <section key={group.category} className="grid gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">{group.category}</h4>
                    <span className="leftly-chip leftly-chip-count leftly-chip-muted px-2.5 py-1 text-[11px] font-semibold">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="grid gap-2">
                    {group.items.map((template) => {
                      const isSetAside =
                        template.kind === 'bill' && template.setAsideEnabled && (template.setAsideAmount ?? 0) > 0
                      const planName = normalizeRecurringPlanName(template.planName)
                      const scheduleLabel = formatRecurringScheduleLabel(template)

                      return (
                        <ItemRow
                          key={template.id}
                          title={template.name}
                          subtitle={`${scheduleLabel}${template.amountVaries ? ' · Amount changes' : ''}${isSetAside ? ` · Saving ${formatCurrency(template.setAsideAmount ?? 0)} each paycheck` : ''}${(template.setAsideSaved ?? 0) > 0 ? ` · ${formatCurrency(template.setAsideSaved ?? 0)} saved` : ''}${planName !== MAIN_BILL_PLAN ? ` · ${formatRecurringGroupLabel(planName)}` : ''}`}
                          amount={formatCurrency(template.amount)}
                          status={!template.isActive ? 'Inactive' : template.kind === 'bill' ? undefined : 'Planned'}
                          statusTone={template.isActive ? 'default' : 'muted'}
                          dimmed={!template.isActive}
                          onOpen={() => startEdit(template)}
                          openLabel={`Edit ${template.name}`}
                        />
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

function Panel({ title, action, helper, children }: { title: string; action: string; helper?: string; children: ReactNode }) {
  return (
    <section className="leftly-shell p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-800/70 pb-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          {helper ? <p className="mt-1 text-sm leading-6 text-slate-400">{helper}</p> : null}
        </div>
        <span className="leftly-chip leftly-chip-count leftly-chip-muted px-3 py-1 text-xs font-medium">{action}</span>
      </div>
      {children}
    </section>
  )
}

function EmptyState({
  title,
  text,
  actionLabel,
  onAction,
}: {
  title: string
  text: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="leftly-empty grid gap-3">
      <div>
        <p className="text-sm font-medium text-white">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-400">{text}</p>
      </div>
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className={buttonStyles.secondary + ' w-full sm:w-auto'}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}


function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}
