import type { ReactNode } from 'react'
import { describeDaysAway, type UpcomingItem, type UpcomingKind } from '../lib/upcoming'
import { IconTile } from './ui'
import { icons } from './iconSet'

const KIND_ICON: Record<UpcomingKind, ReactNode> = {
  bill: icons.receipt,
  payday: icons.cash,
  subscription: icons.play,
  goal: icons.piggy,
}

function formatDay(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function UpcomingList({ items, formatCurrency }: { items: UpcomingItem[]; formatCurrency: (value: number) => string }) {
  return (
    <ul className="grid gap-2.5">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-cyan-400/10 bg-slate-950/40 p-3">
          <IconTile warn={item.overdue}>{KIND_ICON[item.kind]}</IconTile>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold text-white">{item.title}</span>
            <span className={`block text-xs ${item.overdue ? 'text-amber-300' : 'text-slate-400'}`}>
              {describeDaysAway(item.daysAway)} · {formatDay(item.date)}
            </span>
          </span>
          {item.amount !== undefined ? <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(item.amount)}</span> : null}
        </li>
      ))}
    </ul>
  )
}

export function UpcomingSection({ items, formatCurrency }: { items: UpcomingItem[]; formatCurrency: (value: number) => string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section className="leftly-glass p-4" aria-label="Next 30 days">
        <h3 className="text-base font-semibold text-white">Next 30 days</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">
          Unpaid bills, your next payday, subscription renewals and savings goal dates, all in one list. This is a look ahead inside the app; it does not send notifications.
        </p>
        <div className="mt-4">
          {items.length === 0 ? (
            <div className="leftly-empty">
              <p className="text-sm font-medium text-white">Nothing coming up</p>
              <p className="mt-1 text-sm leading-6 text-slate-400">Bills with due dates, subscriptions and goal dates will show up here.</p>
            </div>
          ) : (
            <UpcomingList items={items} formatCurrency={formatCurrency} />
          )}
        </div>
      </section>
    </div>
  )
}

export function UpcomingCard({
  items,
  formatCurrency,
  onSeeAll,
}: {
  items: UpcomingItem[]
  formatCurrency: (value: number) => string
  onSeeAll: () => void
}) {
  const shown = items.slice(0, 4)
  return (
    <section className="leftly-glass grid gap-3 p-4" aria-label="Coming up">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-white">Coming up</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Next 7 days, besides the bills above
          </p>
        </div>
        <button type="button" onClick={onSeeAll} className="leftly-pill shrink-0" aria-label="See all upcoming">See all</button>
      </div>
      <UpcomingList items={shown} formatCurrency={formatCurrency} />
    </section>
  )
}
