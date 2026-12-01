import type { TrendsViewModel } from '../lib/trends'
import { HeroCard } from './ui'

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function TrendsSection({ trends, formatCurrency }: { trends: TrendsViewModel; formatCurrency: (value: number) => string }) {
  if (trends.periodCount === 0 && trends.habitPeriods === 0) {
    return (
      <section className="leftly-glass p-4" aria-label="Trends and habits">
        <div className="leftly-empty">
          <p className="text-sm font-medium text-white">Trends start after your first finished pay period</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">When you start a new pay period, the old one is saved to History and Leftly begins to spot streaks and habits.</p>
        </div>
      </section>
    )
  }

  const maxLeftover = Math.max(1, ...trends.leftover.map((period) => Math.abs(period.leftover)))
  const maxWeekday = Math.max(1, ...trends.weekdays.map((day) => day.total))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <HeroCard
        label="Leftover streak"
        value={trends.leftoverStreak > 0 ? plural(trends.leftoverStreak, 'pay period') : 'No streak yet'}
        caption={
          trends.leftoverStreak > 0
            ? `In a row with money left over.${trends.onTimeStreak > 0 ? ` Bills on time for ${plural(trends.onTimeStreak, 'period')} running.` : ''}`
            : trends.onTimeStreak > 0
              ? `Bills paid on time for ${plural(trends.onTimeStreak, 'period')} running.`
              : 'Finish a pay period with money left over to start one.'
        }
      />

      {trends.leftover.length > 0 ? (
        <section className="leftly-glass p-4" aria-label="Leftover by pay period">
          <h3 className="text-base font-semibold text-white">Leftover by pay period</h3>
          <p className="mt-1 text-xs text-slate-400">The last {plural(trends.leftover.length, 'finished period')}, oldest first.</p>
          <ul className="mt-4 grid gap-3">
            {trends.leftover.map((period) => (
              <li key={period.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words text-slate-300">{period.label}</span>
                  <span className={`shrink-0 font-semibold ${period.leftover < 0 ? 'text-amber-300' : 'text-white'}`}>{formatCurrency(period.leftover)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-950/60" aria-hidden="true">
                  <div
                    className={`leftly-progress-fill ${period.leftover < 0 ? 'bg-amber-400' : 'leftly-progress-emerald'}`}
                    style={{ width: `${Math.max(3, (Math.abs(period.leftover) / maxLeftover) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="leftly-glass p-4" aria-label="Categories on the move">
        <h3 className="text-base font-semibold text-white">Categories on the move</h3>
        {trends.categoryMoves.length === 0 ? (
          <p className="mt-2 text-sm leading-6 text-slate-400">
            {trends.periodCount < 2 ? 'Needs at least two finished pay periods to compare.' : 'Nothing has changed much since your earlier pay periods.'}
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs text-slate-400">Your latest finished pay period against the average of the ones before it.</p>
            <ul className="mt-3 grid gap-2.5">
              {trends.categoryMoves.map((move) => (
                <li key={move.category} className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold text-white">{move.category}</span>
                    <span className="block text-xs text-slate-400">{formatCurrency(move.latest)} vs {formatCurrency(move.average)} usual</span>
                  </span>
                  <span className={`shrink-0 text-sm font-semibold ${move.direction === 'up' ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {move.direction === 'up' ? 'Up' : 'Down'} {formatCurrency(Math.abs(move.change))}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="leftly-glass p-4" aria-label="Spending by weekday">
        <h3 className="text-base font-semibold text-white">Spending by weekday</h3>
        {trends.busiestWeekday ? (
          <>
            <p className="mt-1 text-xs text-slate-400">
              {trends.busiestWeekday.label} is your biggest spending day. Based on {plural(trends.habitPeriods, 'pay period')}, not counting set-asides.
            </p>
            <ul className="mt-4 grid gap-2.5">
              {trends.weekdays.map((day) => (
                <li key={day.weekday} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="text-slate-300">{day.label.slice(0, 3)}</span>
                  <span className="block h-2 overflow-hidden rounded-full bg-slate-950/60" aria-hidden="true">
                    <span className="leftly-progress-fill leftly-progress-cyan block h-full" style={{ width: `${day.total > 0 ? Math.max(3, (day.total / maxWeekday) * 100) : 0}%` }} />
                  </span>
                  <span className="text-xs text-slate-400">{formatCurrency(day.total)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm leading-6 text-slate-400">Log some expenses and your busiest days will show up here.</p>
        )}
      </section>

      {trends.repeatSpots.length > 0 ? (
        <section className="leftly-glass p-4" aria-label="Where you spend again and again">
          <h3 className="text-base font-semibold text-white">Where you spend again and again</h3>
          <p className="mt-1 text-xs text-slate-400">Expenses with the same name, 3 or more times.</p>
          <ul className="mt-3 grid gap-2.5">
            {trends.repeatSpots.map((spot) => (
              <li key={spot.name} className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-white">{spot.name}</span>
                  <span className="block text-xs text-slate-400">{spot.count} times</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(spot.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
