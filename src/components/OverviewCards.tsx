// Overview screen cards: Safe to Spend, forecast, allocation, bills and list rows.
import type { ReactNode } from 'react'
import {
  type BudgetPeriod,
} from '../types/budget'
import { type ForecastViewModel } from '../lib/forecast'
import { formatDateLabel, formatDateRangeLabel } from '../lib/dateLabels'
import { forecastStatusClass, forecastStatusLabel, formatHistoryPeriodLabel, getSafePercent } from '../lib/appHelpers'
import type { OverviewTotals, BillPaymentSummary, DueSoonBillRow } from '../types/app'
import { EmptyState, Field, Badge, IconTile } from './ui'
import { icons } from './iconSet'

export function FinancialPulseHero({
  payPeriod,
  totals,
  formatCurrency,
}: {
  payPeriod: BudgetPeriod | null
  totals: OverviewTotals
  formatCurrency: (value: number) => string
}) {
  const leftoverStatus =
    totals.leftover < 0
      ? 'Over budget'
      : totals.leftover === 0
        ? 'Fully allocated'
        : 'Available after bills and spending'
  const rangeLabel = payPeriod ? formatDateRangeLabel(payPeriod.startDate, payPeriod.endDate) : 'No active pay period'
  // The math, line by line like a paycheck sheet: Money in minus each group equals what is left (Proposal 03).
  // A bill paid from money set aside is not charged again: the set-aside lines already counted it.
  const billsFromThisPaycheck = totals.totalPlannedBills - totals.coveredBySetAside
  const spending = totals.totalExpenses - totals.totalSetAside
  const lines: Array<{ label: string; amount: number }> = [
    { label: 'Bills', amount: billsFromThisPaycheck },
    ...(totals.totalSetAside > 0 ? [{ label: 'Set aside', amount: totals.totalSetAside }] : []),
    { label: 'Spending', amount: spending },
    ...(totals.subscriptionCharges > 0 ? [{ label: 'Subscriptions', amount: totals.subscriptionCharges }] : []),
  ]

  return (
    <section className="leftly-hero" aria-labelledby="financial-pulse-title">
      <div className="relative z-10 min-w-0">
        <p id="financial-pulse-title" className="leftly-hero-label">Safe to spend</p>
        <p className={`leftly-hero-value break-words ${totals.safeToSpend < 0 ? 'text-rose-100' : ''}`}>
          {formatCurrency(totals.safeToSpend)}
        </p>
        <p className="mt-2 text-xs text-cyan-100/80">{leftoverStatus} · {rangeLabel}</p>
      </div>
      <dl className="relative z-10 mt-4 grid gap-1 rounded-2xl border border-cyan-200/10 bg-slate-950/35 px-3 py-2.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-cyan-100/75">Money in</dt>
          <dd className="font-semibold text-white">{formatCurrency(totals.income)}</dd>
        </div>
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-cyan-100/75">{line.label}</dt>
            <dd className="font-semibold text-white">&minus; {formatCurrency(line.amount)}</dd>
          </div>
        ))}
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-cyan-200/10 pt-1.5">
          <dt className="font-semibold text-white">Money left over</dt>
          <dd className="font-bold text-white">{formatCurrency(totals.safeToSpend)}</dd>
        </div>
      </dl>
      {totals.coveredBySetAside > 0 ? (
        <p className="relative z-10 mt-2 text-xs text-cyan-100/80">
          {formatCurrency(totals.coveredBySetAside)} of bills is paid from money you set aside, so it is not counted twice.
        </p>
      ) : null}
      {totals.leftover !== totals.safeToSpend || (payPeriod?.rolloverAmount && payPeriod.rolloverAmount > 0) ? (
        <p className="relative z-10 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-cyan-100/80">
          {totals.leftover !== totals.safeToSpend ? (
            <span>Left after all activity: <strong className="text-white">{formatCurrency(totals.leftover)}</strong></span>
          ) : null}
          {payPeriod?.rolloverAmount && payPeriod.rolloverAmount > 0 ? <span>Rollover {formatCurrency(payPeriod.rolloverAmount)}</span> : null}
        </p>
      ) : null}
    </section>
  )
}

export function NextPaycheckForecastCard({
  forecast,
  formatCurrency,
  onView,
}: {
  forecast: ForecastViewModel
  formatCurrency: (value: number) => string
  onView: () => void
}) {
  return (
    <section className="leftly-glass p-3.5 sm:p-4" aria-label="Next paycheck forecast">
      <button
        type="button"
        onClick={onView}
        disabled={!forecast.available}
        className="flex w-full items-center gap-3 text-left disabled:cursor-default"
        aria-label="View next paycheck forecast details"
      >
        <IconTile>{icons.chart}</IconTile>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.95rem] font-semibold text-white">Cash flow forecast</span>
          <span className="block text-xs text-slate-400">
            {forecast.available ? 'To your next paycheck' : 'Forecast unavailable'}
          </span>
        </span>
        {forecast.available ? (
          <span className="shrink-0 text-right">
            <span className="block whitespace-nowrap text-base font-semibold tracking-[-0.02em] text-cyan-300">{formatCurrency(forecast.projectedLeft)}</span>
            <span className={`block whitespace-nowrap text-[11px] font-semibold ${forecastStatusClass(forecast.status)}`}>{forecastStatusLabel(forecast.status)}</span>
          </span>
        ) : null}
        <span className="shrink-0 text-slate-500" aria-hidden="true">›</span>
      </button>
    </section>
  )
}

export function ForecastDetail({
  forecast,
  incomeDraft,
  incomeError,
  includeCarryover,
  defaultIncome,
  formatCurrency,
  onIncomeChange,
  onCarryoverChange,
  onReset,
}: {
  forecast: ForecastViewModel
  incomeDraft: string
  incomeError: string
  includeCarryover: boolean
  defaultIncome: number
  formatCurrency: (value: number) => string
  onIncomeChange: (value: string) => void
  onCarryoverChange: (value: boolean) => void
  onReset: () => void
}) {
  if (!forecast.available) {
    return <EmptyState title="Forecast unavailable" text={forecast.unavailableReason ?? 'Set a valid active pay period before opening a forecast.'} />
  }

  return (
    <div className="grid gap-5">
      <div className="leftly-shell-soft grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <div><p className="leftly-panel-label">Estimated period</p><p className="mt-1 text-sm font-semibold text-white">{formatHistoryPeriodLabel(forecast.forecastStart, forecast.forecastEnd)}</p></div>
        <div><p className="leftly-panel-label">Projected result</p><p className={`mt-1 break-words text-xl font-semibold ${forecastStatusClass(forecast.status)}`}>{formatCurrency(forecast.projectedLeft)}</p><p className="mt-1 text-xs text-slate-400">{forecastStatusLabel(forecast.status)}</p></div>
        <div><p className="leftly-panel-label">Default income</p><p className="mt-1 text-sm font-semibold text-white">{formatCurrency(defaultIncome)}</p></div>
      </div>

      <div className="leftly-shell-soft grid gap-4 p-4 sm:p-5">
        <div><p className="leftly-panel-label">What-if income</p><p className="leftly-panel-copy">Temporarily test a different next paycheck. This is not saved.</p></div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Expected income">
            <input
              type="text"
              inputMode="decimal"
              value={incomeDraft}
              onChange={(event) => onIncomeChange(event.target.value)}
              aria-invalid={Boolean(incomeError)}
              aria-describedby={incomeError ? 'forecast-income-error' : undefined}
            />
          </Field>
          <button type="button" className="button-secondary w-full sm:w-auto" onClick={onReset}>Reset</button>
        </div>
        {incomeError ? <p id="forecast-income-error" className="text-sm text-rose-200" role="alert">{incomeError}</p> : null}
      </div>

      <div className="leftly-shell-soft grid gap-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <input id="forecast-carryover" type="checkbox" checked={includeCarryover} onChange={(event) => onCarryoverChange(event.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-400 focus:ring-cyan-400" />
          <div><label htmlFor="forecast-carryover" className="font-semibold text-white">Include potential carryover</label><p className="mt-1 text-sm leading-6 text-slate-400">Subtract currently unpaid active-period bills as a scenario only. This does not change closeout or bill status.</p></div>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-400">Potential unpaid carryover</span><strong className="text-amber-100">{formatCurrency(forecast.potentialCarryoverTotal)}</strong></div>
        {forecast.potentialCarryoverCharged < forecast.potentialCarryoverTotal ? (
          <p className="text-xs text-slate-400">
            {formatCurrency(forecast.potentialCarryoverTotal - forecast.potentialCarryoverCharged)} of it is paid from money you set aside.
          </p>
        ) : null}
      </div>

      <section aria-labelledby="forecast-bills-title">
        <h3 id="forecast-bills-title" className="text-base font-semibold text-white">Scheduled Bill Plan items</h3>
        {forecast.projectedBills.length === 0 ? <p className="mt-2 text-sm leading-6 text-slate-400">No scheduled Bill Plan items fall in this estimated period.</p> : (
          <ul className="mt-3 grid gap-2" aria-label="Projected Bill Plan bills">
            {forecast.projectedBills.map((bill) => <li key={`${bill.templateId}:${bill.dueDate}`} className="leftly-compact-list-card"><div className="min-w-0"><p className="break-words text-sm font-semibold text-white">{bill.name}</p><p className="mt-1 text-xs text-slate-400">{formatDateLabel(bill.dueDate)} · {bill.category}</p></div><p className="shrink-0 text-sm font-semibold text-white">{formatCurrency(bill.amount)}</p></li>)}
          </ul>
        )}
      </section>

      <div className="grid gap-2 text-sm leading-6 text-slate-400">
        <p><strong className="text-slate-200">Formula:</strong> {formatCurrency(forecast.expectedIncome)} − {formatCurrency(forecast.scheduledBillTotal)}{includeCarryover ? ` − ${formatCurrency(forecast.potentialCarryoverCharged)}` : ''} = {formatCurrency(forecast.projectedLeft)}.</p>
        {forecast.setAsidesTotal > 0 || forecast.coveredBySetAside > 0 ? (
          <p>
            Bills include {formatCurrency(forecast.setAsidesTotal)} set aside from that paycheck
            {forecast.coveredBySetAside > 0 ? ` and leave out ${formatCurrency(forecast.coveredBySetAside)} paid from money already set aside` : ''}.
          </p>
        ) : null}
        <p><strong className="text-slate-200">Assumptions:</strong> current-period income, the current period&apos;s inclusive date length, enabled Bill Plan bills in this range, and potential unpaid carryover only when enabled.</p>
        <p><strong className="text-slate-200">Not included:</strong> unplanned spending, new bills, unentered income changes, bank balances, pending transactions, or a guaranteed future result.</p>
      </div>
    </div>
  )
}

export function PaycheckAllocation({
  totals,
  formatCurrency,
}: {
  totals: OverviewTotals
  formatCurrency: (value: number) => string
}) {
  const otherExpenses = Math.max(0, totals.totalExpenses - totals.totalSetAside)
  // Bills paid from money set aside are already in the Set-asides slice.
  const billsFromThisPaycheck = Math.max(0, totals.totalPlannedBills - totals.coveredBySetAside)
  const remaining = Math.max(0, totals.leftover)
  const overBudget = Math.max(0, -totals.leftover)
  const buckets = [
    { key: 'bills', label: 'Planned bills', amount: billsFromThisPaycheck, className: 'leftly-allocation-bills' },
    { key: 'set-asides', label: 'Set-asides', amount: totals.totalSetAside, className: 'leftly-allocation-setaside' },
    { key: 'expenses', label: 'Other expenses', amount: otherExpenses, className: 'leftly-allocation-expenses' },
    { key: 'subscriptions', label: 'Subscriptions', amount: totals.subscriptionCharges, className: 'leftly-allocation-expenses' },
    { key: 'remaining', label: 'Remaining', amount: remaining, className: 'leftly-allocation-remaining' },
  ].filter((bucket) => bucket.amount > 0)
  const allocated = billsFromThisPaycheck + totals.totalSetAside + otherExpenses + totals.subscriptionCharges
  const visualTotal = Math.max(totals.income, allocated + remaining)
  const canShowBar = totals.income > 0 && visualTotal > 0

  return (
    <section className="leftly-overview-section">
      <OverviewSectionHeader
        title="Paycheck allocation"
        description="Planned bills, set-asides, other expenses, and what remains from this pay period."
        aside={overBudget > 0 ? <span className="leftly-chip leftly-chip-warning px-2.5 py-1 text-[10px]">Over by {formatCurrency(overBudget)}</span> : undefined}
      />

      {canShowBar ? (
        <>
          <div className="sr-only">
            Paycheck allocation: {buckets.map((bucket) => `${bucket.label} ${formatCurrency(bucket.amount)}`).join(', ')}
            {overBudget > 0 ? `, over budget by ${formatCurrency(overBudget)}` : ''}
          </div>
          <div className="leftly-allocation-bar mt-4" aria-hidden="true">
            {buckets.map((bucket) => (
              <div
                key={bucket.key}
                className={`leftly-allocation-segment ${bucket.className}`}
                style={{ width: `${getSafePercent(bucket.amount, visualTotal)}%` }}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="mt-4 rounded-[1.1rem] border border-dashed border-slate-700/90 bg-slate-950/45 px-3 py-3 text-sm leading-6 text-slate-400">
          Allocation appears after income is set. Exact bill, set-aside, and expense amounts are still listed below.
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ...buckets,
          ...(overBudget > 0 ? [{ key: 'over', label: 'Over budget', amount: overBudget, className: 'leftly-allocation-over' }] : []),
        ].map((bucket) => (
          <div key={bucket.key} className="leftly-allocation-legend-item">
            <span className={`leftly-allocation-dot ${bucket.className}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">{bucket.label}</p>
              <p className="mt-1 break-words text-xs text-slate-400">{formatCurrency(bucket.amount)}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function BillPaymentProgress({
  summary,
  formatCurrency,
}: {
  summary: BillPaymentSummary
  formatCurrency: (value: number) => string
}) {
  const progress = getSafePercent(summary.paidAmount, summary.totalAmount)
  const progressLabel = summary.totalAmount > 0 ? `${Math.round(progress)}% paid by amount` : 'No bills yet'

  return (
    <section className="leftly-overview-section leftly-overview-section-quiet" aria-labelledby="bill-payment-progress-title">
      <OverviewSectionHeader title="Bills" description="Payment progress" />
      <div className="mt-3">
        <div className="flex items-center justify-between gap-3">
          <p id="bill-payment-progress-title" className="text-sm font-semibold text-white">{progressLabel}</p>
          <span className="text-xs text-slate-400">{summary.paidCount} of {summary.totalCount} paid</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800/90" role="progressbar" aria-label="Bill payment progress by amount" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className="leftly-progress-fill leftly-progress-emerald" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-400">{formatCurrency(summary.unpaidAmount)} unpaid</p>
      </div>
    </section>
  )
}

export function OverviewSectionHeader({
  title,
  description,
  aside,
}: {
  title: string
  description: string
  aside?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="leftly-card-title">{title}</p>
        <p className="mt-1 leftly-card-helper">{description}</p>
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  )
}

export function OverviewActionCard({
  eyebrow,
  title,
  helper,
  onClick,
  disabled = false,
  tone = 'default',
  wide = false,
  icon,
}: {
  eyebrow: string
  title: string
  helper: string
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'accent'
  wide?: boolean
  icon?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${title}. ${helper}`}
      className={`leftly-overview-action-card w-full ${tone === 'accent' ? 'leftly-overview-action-card-accent' : ''} ${wide ? 'sm:col-span-2' : ''} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {icon ? <span className="leftly-action-icon" aria-hidden="true">{icon}</span> : null}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-[-0.01em] text-white" data-eyebrow={eyebrow}>{title}</span>
        <span className="mt-0.5 block truncate text-[11px] leading-4 text-slate-400">{helper}</span>
      </span>
    </button>
  )
}

export function DueSoonStatusBadge({ status, tone }: { status: DueSoonBillRow['status']; tone: DueSoonBillRow['statusTone'] }) {
  const className =
    tone === 'rose'
      ? 'border-rose-500/20 bg-rose-500/10 text-rose-100'
      : tone === 'cyan'
        ? 'border-cyan-400/20 bg-cyan-400/10 text-cyan-100'
        : 'border-amber-500/20 bg-amber-500/10 text-amber-100'

  const shortLabel = status === 'Due in next 7 days' ? 'This week' : status

  return <span className={`leftly-chip whitespace-nowrap px-2 py-0.5 text-[10px] ${className}`}>{shortLabel}</span>
}

export function BillPaymentSummaryBlock({
  summary,
  formatCurrency,
  label,
}: {
  summary: BillPaymentSummary
  formatCurrency: (value: number) => string
  label: string
}) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-950/50 px-3 py-3 sm:px-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            {summary.paidCount} of {summary.totalCount} bill{summary.totalCount === 1 ? '' : 's'} paid
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            {formatCurrency(summary.paidAmount)} paid · {formatCurrency(summary.unpaidAmount)} remaining
          </p>
        </div>
        <Badge muted>{label}</Badge>
      </div>
    </div>
  )
}

export function OverviewListRow({
  title,
  badges,
  meta,
  amount,
  actions,
  icon,
}: {
  title: string
  badges?: ReactNode
  meta: ReactNode
  amount: string
  actions?: ReactNode
  icon?: ReactNode
}) {
  return (
    <article className="leftly-overview-list-row">
      <div className="flex items-start gap-3">
        {icon ? <IconTile>{icon}</IconTile> : null}
        <div className="leftly-overview-list-main flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-white">{title}</p>
            {badges}
          </div>
          <div className="text-[11px] leading-5 text-slate-400">{meta}</div>
        </div>
        <p className="shrink-0 pt-0.5 text-sm font-semibold text-white">{amount}</p>
      </div>
      {actions ? <div className="leftly-overview-inline-actions">{actions}</div> : null}
    </article>
  )
}

export type BreakdownSlice = { label: string; value: number }

const BREAKDOWN_COLORS = ['#34d399', '#22d3ee', '#818cf8', '#c084fc', '#fbbf24', '#94a3b8']

/** Donut of spending by category with a legend; stacks full width on phones. */
export function SpendingBreakdownCard({
  slices,
  total,
  formatCurrency,
  onView,
}: {
  slices: BreakdownSlice[]
  total: number
  formatCurrency: (value: number) => string
  onView: () => void
}) {
  const stops = slices.map((slice, index) => {
    const before = slices.slice(0, index).reduce((sum, item) => sum + item.value, 0)
    const start = total > 0 ? (before / total) * 100 : 0
    const end = total > 0 ? ((before + slice.value) / total) * 100 : 0
    return `${BREAKDOWN_COLORS[index % BREAKDOWN_COLORS.length]} ${start}% ${end}%`
  })

  return (
    <section className="leftly-glass p-3.5 sm:p-4" aria-label="Spending breakdown">
      <button type="button" onClick={onView} className="flex w-full items-start justify-between gap-2 text-left" aria-label="View spending by category">
        <span>
          <span className="block text-base font-semibold text-white">Spending breakdown</span>
          <span className="block text-xs text-slate-400">This pay period</span>
        </span>
        <span className="text-slate-500" aria-hidden="true">›</span>
      </button>
      {slices.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Your spending will show here after you add an expense.</p>
      ) : (
        <div className="mt-3 flex items-center gap-4">
          <div
            className="leftly-donut"
            style={{ background: `conic-gradient(${stops.join(', ')})` }}
            role="img"
            aria-label={`Spending by category, ${formatCurrency(total)} total`}
          >
            <span className="leftly-donut-center">
              <strong className="block text-sm text-white">{formatCurrency(total)}</strong>
              <span className="block text-[10px] text-slate-400">Spent</span>
            </span>
          </div>
          <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
            {slices.map((slice, index) => (
              <li key={slice.label} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: BREAKDOWN_COLORS[index % BREAKDOWN_COLORS.length] }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-slate-200">{slice.label}</span>
                <span className="shrink-0 font-semibold text-slate-300">{total > 0 ? Math.round((slice.value / total) * 100) : 0}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
