import { formatDateRangeLabel } from '../lib/dateLabels'
import { BALANCE_STALE_DAYS, type CashFlowViewModel } from '../lib/cashflow'
import { HeroCard } from './ui'

function shortDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function CashFlowSection({
  cashFlow,
  formatCurrency,
  onOpenAccounts,
  balanceAge,
}: {
  cashFlow: CashFlowViewModel
  balanceAge?: { days: number | null; oldestOn: string | null } | null
  formatCurrency: (value: number) => string
  onOpenAccounts: () => void
}) {
  if (!cashFlow.available) {
    return (
      <section className="leftly-glass p-4" aria-label="4-week cash flow">
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">Cash flow needs a paycheck</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">{cashFlow.unavailableReason}</p>
        </div>
      </section>
    )
  }

  const biggest = Math.max(1, ...cashFlow.weeks.map((week) => Math.abs(week.endBalance)))
  const lowestWeek = cashFlow.lowest ? cashFlow.weeks[cashFlow.lowest.week] : null
  const negativeWeek = cashFlow.weeks.find((week) => week.lowBalance < 0)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {cashFlow.hasStartingBalance ? (
        <HeroCard
          label="Balance in 4 weeks"
          value={formatCurrency(cashFlow.endBalance)}
          caption={
            lowestWeek && cashFlow.lowest
              ? `Lowest point: ${formatCurrency(cashFlow.lowest.balance)} during week ${cashFlow.lowest.week + 1}. Starting from ${formatCurrency(cashFlow.startingBalance)} in checking and cash.`
              : ''
          }
        />
      ) : (
        <HeroCard
          label="Change over 4 weeks"
          value={formatCurrency(cashFlow.endBalance)}
          caption="Money in minus money out. Add a checking or cash account to see real balances."
        />
      )}

      {cashFlow.hasStartingBalance && balanceAge && (balanceAge.days === null || balanceAge.days >= BALANCE_STALE_DAYS) ? (
        <div className="leftly-banner-warning flex flex-wrap items-center justify-between gap-3" role="status">
          <p className="min-w-0 flex-1 text-sm">
            {balanceAge.days === null || !balanceAge.oldestOn
              ? 'Your checking or cash balance has no update date, so this forecast may start from an old number.'
              : `Your balance was last updated ${balanceAge.days} days ago (${shortDate(balanceAge.oldestOn)}), so this forecast may start from an old number.`}
          </p>
          <button type="button" onClick={onOpenAccounts} className="button-secondary w-full sm:w-auto">Update balances</button>
        </div>
      ) : null}

      {cashFlow.goesNegative && negativeWeek ? (
        <p className="leftly-banner-warning" role="status">
          Your balance could drop below zero in week {negativeWeek.index + 1} ({formatDateRangeLabel(negativeWeek.start, negativeWeek.end)}). A bill might need to move, or some spending might need to wait for payday.
        </p>
      ) : null}

      {!cashFlow.hasStartingBalance ? (
        <section className="leftly-glass grid gap-3 p-4" aria-label="Add an account">
          <p className="text-sm leading-6 text-slate-300">Without a checking or cash account, Leftly can only show how much comes in and goes out each week, not your balance.</p>
          <button type="button" onClick={onOpenAccounts} className="button-secondary w-full sm:w-auto">Open Accounts</button>
        </section>
      ) : null}

      <ol className="grid gap-4" aria-label="Weeks">
        {cashFlow.weeks.map((week) => (
          <li key={week.index} className="leftly-glass p-4">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white">Week {week.index + 1}</h3>
                <p className="text-xs text-slate-400">{formatDateRangeLabel(week.start, week.end)}</p>
              </div>
              <p className={`shrink-0 text-lg font-semibold ${week.endBalance < 0 ? 'text-amber-300' : 'text-white'}`}>{formatCurrency(week.endBalance)}</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-950/60" aria-hidden="true">
              <div
                className={`leftly-progress-fill ${week.endBalance < 0 ? 'bg-amber-400' : 'leftly-progress-emerald'}`}
                style={{ width: `${Math.max(3, (Math.abs(week.endBalance) / biggest) * 100)}%` }}
              />
            </div>
            <dl className="mt-3 grid gap-1.5 text-sm">
              {week.income > 0 ? <Row label="Paychecks" value={`+${formatCurrency(week.income)}`} good /> : null}
              {week.bills > 0 ? <Row label="Bills" value={`−${formatCurrency(week.bills)}`} /> : null}
              {week.subscriptions > 0 ? <Row label="Subscriptions" value={`−${formatCurrency(week.subscriptions)}`} /> : null}
              {week.spending > 0 ? <Row label="Everyday spending (estimate)" value={`−${formatCurrency(week.spending)}`} /> : null}
            </dl>
            {week.events.length > 0 ? (
              <ul className="mt-3 grid gap-1 border-t border-cyan-400/10 pt-3 text-xs text-slate-400">
                {week.events.map((event) => (
                  <li key={event.id} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{shortDate(event.date)} · {event.name}</span>
                    <span className="shrink-0">{event.kind === 'income' ? '+' : '−'}{formatCurrency(event.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>

      <p className="text-xs leading-5 text-slate-400">
        An estimate. It uses your unpaid bills, Bill Plan items for the next pay periods, subscription renewals and your paycheck amount{cashFlow.dailySpending > 0 ? `, plus about ${formatCurrency(cashFlow.dailySpending)} a day of everyday spending based on your recent pay periods` : ''}. Debt payments, savings goals and one-off purchases are not included unless they are bills.
      </p>
    </div>
  )
}

function Row({ label, value, good = false }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-300">{label}</dt>
      <dd className={`shrink-0 font-semibold ${good ? 'text-emerald-300' : 'text-white'}`}>{value}</dd>
    </div>
  )
}
