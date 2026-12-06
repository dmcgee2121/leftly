import type { ReactNode } from 'react'
import { HeroCard, IconTile } from './ui'
import { icons } from './iconSet'
import { forecastStatusClass, forecastStatusLabel } from '../lib/appHelpers'
import type { ForecastViewModel } from '../lib/forecast'
import type { PlanningHorizon } from '../lib/planningHorizon'
import { PlusCompactGate, PlusLockedCard } from './PlusGate'
import type { InsightAction, SmartInsight } from '../lib/smartInsights'

function PlanCard({ icon, title, caption, aside, children }: { icon: ReactNode; title: string; caption?: string; aside?: ReactNode; children?: ReactNode }) {
  return (
    <section className="leftly-glass grid gap-3 p-4" aria-label={title}>
      <div className="flex items-start gap-3">
        <IconTile>{icon}</IconTile>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          {caption ? <p className="mt-0.5 text-sm leading-6 text-slate-400">{caption}</p> : null}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      {children}
    </section>
  )
}

export function PlansSection({
  forecast,
  horizon,
  insights,
  hasLockedInsights = false,
  formatCurrency,
  onOpenForecast,
  onOpenHorizon,
  onInsightAction,
  goalSummary,
  onOpenGoals,
  debtSummary,
  onOpenDebt,
  onOpenCashFlow,
}: {
  forecast: ForecastViewModel
  horizon: PlanningHorizon
  insights: SmartInsight[]
  /** True when forecast or target insights exist but are hidden because the person does not have Plus. */
  hasLockedInsights?: boolean
  formatCurrency: (value: number) => string
  onOpenForecast: () => void
  onOpenHorizon: () => void
  onInsightAction: (action: InsightAction) => void
  goalSummary: { count: number; reachedCount: number; saved: number; target: number; percent: number }
  onOpenGoals: () => void
  debtSummary: { count: number; balance: number; minPayments: number }
  onOpenDebt: () => void
  onOpenCashFlow: () => void
}) {
  return (
    <div className="grid gap-3">
      <PlusCompactGate feature="forecast-hero" title="Next paycheck plan" description="See what is left after your next paycheck and planned bills.">
        {forecast.available ? (
          <HeroCard
            label="Next paycheck plan"
            value={formatCurrency(forecast.projectedLeft)}
            caption={forecastStatusLabel(forecast.status)}
          >
            <div className="relative z-10 mt-3 grid grid-cols-2 gap-2 text-sm text-cyan-50/90">
              <div><p className="text-xs opacity-80">Expected income</p><p className="font-semibold">{formatCurrency(forecast.expectedIncome)}</p></div>
              <div><p className="text-xs opacity-80">Planned bills</p><p className="font-semibold">{formatCurrency(forecast.scheduledBillTotal)}</p></div>
            </div>
          </HeroCard>
        ) : (
          <div className="leftly-glass p-4">
            <p className="text-sm leading-6 text-slate-400">Set up your paycheck on the Overview to see a plan for the next one.</p>
          </div>
        )}
      </PlusCompactGate>

      <PlusCompactGate feature="planner" title="Paycheck planner" description="Try different income amounts and see what is left after bills.">
        <PlanCard icon={icons.calendar} title="Paycheck planner" caption="Try different income amounts and see what is left after bills.">
          <button type="button" onClick={onOpenForecast} className="button-secondary w-full" aria-label="Open paycheck planner">
            Open planner
          </button>
        </PlanCard>
      </PlusCompactGate>

      <PlusCompactGate feature="cashflow-card" title="4-week cash flow" description="See your balance week by week from paychecks, bills and spending.">
        <PlanCard icon={icons.chart} title="4-week cash flow" caption="See your balance week by week from paychecks, bills and spending.">
          <button type="button" onClick={onOpenCashFlow} className="button-secondary w-full" aria-label="Open 4-week cash flow">
            View cash flow
          </button>
        </PlanCard>
      </PlusCompactGate>

      <PlusCompactGate feature="horizon" title="Planning horizon" description="See your Repeating items across future pay periods.">
        <PlanCard
          icon={icons.calendar}
          title="Planning horizon"
          caption={horizon.available && !horizon.emptyReason ? `${horizon.horizonLabel}: ${formatCurrency(horizon.totalProjectedAmount)} scheduled from your Repeating items.` : 'Add Repeating items to see future pay periods.'}
        >
          <button type="button" onClick={onOpenHorizon} className="button-secondary w-full" aria-label="View planning horizon">
            View planning horizon
          </button>
        </PlanCard>
      </PlusCompactGate>

      <div className="grid gap-3">
        <PlanCard
          icon={icons.piggy}
          title="Savings goals"
          caption={goalSummary.count > 0 ? `${formatCurrency(goalSummary.saved)} saved of ${formatCurrency(goalSummary.target)} across ${goalSummary.count} ${goalSummary.count === 1 ? 'goal' : 'goals'}.` : 'Set a target and watch it grow.'}
        >
          <button type="button" onClick={onOpenGoals} className="button-secondary w-full" aria-label="Open savings goals">
            {goalSummary.count > 0 ? 'View goals' : 'Add a goal'}
          </button>
        </PlanCard>
        <PlusCompactGate feature="debt-card" title="Debt payoff" description="Plan how to pay balances down. Your saved debts stay in More.">
          <PlanCard
            icon={icons.card}
            title="Debt payoff"
            caption={debtSummary.count > 0 ? `${formatCurrency(debtSummary.balance)} owed across ${debtSummary.count} ${debtSummary.count === 1 ? 'debt' : 'debts'}.` : 'Plan how to pay balances down.'}
          >
            <button type="button" onClick={onOpenDebt} className="button-secondary w-full" aria-label="Open debt payoff">
              {debtSummary.count > 0 ? 'View payoff plan' : 'Add a debt'}
            </button>
          </PlanCard>
        </PlusCompactGate>
      </div>

      <section className="grid gap-2" aria-label="Smart insights">
        <p className="leftly-section-label">Smart insights</p>
        {hasLockedInsights ? (
          <PlusLockedCard feature="insights" title="Forecast and target insights" description="Get a heads-up about your next paycheck and your category targets." />
        ) : null}
        {insights.length === 0 && !hasLockedInsights ? (
          <div className="leftly-glass p-4">
            <p className="text-sm leading-6 text-slate-400">Nothing to flag right now. Insights show up here as you add bills, spending and category targets.</p>
          </div>
        ) : (
          insights.map((insight) => (
            <button key={insight.id} type="button" onClick={() => onInsightAction(insight.action)} className="leftly-glass flex items-start gap-3 p-4 text-left">
              <IconTile warn={insight.tone === 'warning'}>{insight.tone === 'good' ? icons.shield : insight.tone === 'warning' ? icons.bolt : icons.chart}</IconTile>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">{insight.title}</span>
                <span className="mt-0.5 block text-sm leading-6 text-slate-400">{insight.detail}</span>
              </span>
              <span className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true">›</span>
            </button>
          ))
        )}
      </section>
      <p className={`sr-only ${forecast.available ? forecastStatusClass(forecast.status) : ''}`}>Plans are estimates based on what you entered.</p>
    </div>
  )
}
