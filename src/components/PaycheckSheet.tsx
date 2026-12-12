import { sheetLineDateLabel, sumCounts, type MoneyOutLine } from '../lib/moneyOut'
import { OverviewSectionHeader } from './OverviewCards'

// The Overview, laid out like the paycheck spreadsheet: Money In, Money Out (every line), Money Left Over.
// Presentation only: the amounts come from the same lines as the Money Out tab, so nothing is calculated twice.
type SheetGroup = { id: string; label: string; lines: MoneyOutLine[] }

function groupLikeTheSheet(lines: readonly MoneyOutLine[]): SheetGroup[] {
  const groups: SheetGroup[] = [
    { id: 'bills', label: 'Bills', lines: lines.filter((line) => line.kind === 'bill') },
    { id: 'set-aside', label: 'Saving up for bills', lines: lines.filter((line) => line.kind === 'set-aside') },
    { id: 'spending', label: 'Spending', lines: lines.filter((line) => line.kind === 'spending') },
    { id: 'subscriptions', label: 'Subscriptions', lines: lines.filter((line) => line.kind === 'subscription') },
  ]
  return groups.filter((group) => group.lines.length > 0)
}

export function PaycheckSheet({
  moneyIn,
  moneyLeftOver,
  lines,
  formatCurrency,
  formatDate,
  onOpenMoneyOut,
}: {
  moneyIn: number
  moneyLeftOver: number
  lines: MoneyOutLine[]
  formatCurrency: (value: number) => string
  formatDate: (value: string) => string
  onOpenMoneyOut: () => void
}) {
  const groups = groupLikeTheSheet(lines)
  const moneyOut = sumCounts(lines)

  return (
    <section className="leftly-overview-section" aria-label="Paycheck sheet" data-testid="paycheck-sheet">
      <OverviewSectionHeader
        title="This paycheck"
        description="Money in, money out, money left over"
        aside={
          <button type="button" onClick={onOpenMoneyOut} className="leftly-hit-text text-sm font-semibold text-cyan-300" >
            Details<span aria-hidden="true"> ›</span><span className="sr-only"> (open Money Out)</span>
          </button>
        }
      />

      <div className="mt-3 grid gap-3">
        <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-emerald-300/15 bg-emerald-400/5 px-3 py-2.5">
          <h3 className="text-sm font-semibold text-white">Money in</h3>
          <p className="min-w-0 break-words text-sm font-bold text-emerald-100" data-testid="sheet-money-in">{formatCurrency(moneyIn)}</p>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-950/40 px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">Money out</h3>
            <p className="min-w-0 break-words text-sm font-bold text-white" data-testid="sheet-money-out">{formatCurrency(moneyOut)}</p>
          </div>
          {groups.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">Nothing coming out yet. Add a bill or an expense.</p>
          ) : (
            <div className="mt-2 grid gap-3">
              {groups.map((group) => (
                <div key={group.id} role="group" aria-label={group.label}>
                  <div className="flex items-baseline justify-between gap-3 border-b border-slate-800/80 pb-1">
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">{group.label}</h4>
                    <span className="text-xs font-semibold text-slate-400">{formatCurrency(sumCounts(group.lines))}</span>
                  </div>
                  <ul className="m-0 list-none p-0">
                    {group.lines.map((line) => {
                      const covered = line.kind === 'bill' && line.covered > 0 ? line.covered : 0
                      return (
                        <li key={line.key} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                          <span className="min-w-0">
                            <span className="block min-w-0 max-w-full [overflow-wrap:anywhere] text-slate-100">{line.name}</span>
                            <span className="block min-w-0 max-w-full [overflow-wrap:anywhere] text-xs text-slate-500">
                              {sheetLineDateLabel(line, formatDate)}
                              {covered > 0 ? ` · ${formatCurrency(covered)} from savings` : ''}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold text-white">{formatCurrency(line.counts)}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-cyan-300/20 bg-cyan-400/5 px-3 py-2.5">
          <h3 className="text-sm font-semibold text-white">Money left over</h3>
          <p className={`min-w-0 break-words text-sm font-bold ${moneyLeftOver < 0 ? 'text-rose-200' : 'text-white'}`} data-testid="sheet-money-left">{formatCurrency(moneyLeftOver)}</p>
        </div>
      </div>
    </section>
  )
}
