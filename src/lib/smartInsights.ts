// Plain-language insights for the Plans screen (LFT-036). Everything here is computed from the
// user's own data on this device; nothing is guessed or invented.

export type InsightAction = 'bills' | 'categories' | 'forecast'
export type InsightTone = 'warning' | 'info' | 'good'

export type SmartInsight = {
  id: string
  tone: InsightTone
  title: string
  detail: string
  action: InsightAction
}

export type SmartInsightInput = {
  dueSoon: Array<{ status: 'Overdue' | 'Due today' | 'Due in next 7 days'; amount: number }>
  spendingSlices: Array<{ label: string; value: number }>
  spendingTotal: number
  targetsOver: string[]
  targetsClose: string[]
  forecast: { available: boolean; projectedLeft: number } | null
  formatCurrency: (value: number) => string
}

/** Look-ahead insights that need Leftly Plus: the forecast ones and the category-target ones. Overdue, due-soon and top-category stay free. */
export const PLUS_INSIGHT_IDS: ReadonlySet<string> = new Set(['targets-over', 'targets-close', 'forecast-shortfall', 'forecast-cushion'])

export function isPlusInsight(insight: Pick<SmartInsight, 'id'>) {
  return PLUS_INSIGHT_IDS.has(insight.id)
}

const MAX_INSIGHTS = 4
const TONE_ORDER: Record<InsightTone, number> = { warning: 0, info: 1, good: 2 }

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function joinNames(names: string[]) {
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
}

/** Pass includePlusInsights false to leave the forecast and target insights out before the list is trimmed. */
export function buildSmartInsights(input: SmartInsightInput, options: { includePlusInsights?: boolean } = {}): SmartInsight[] {
  const includePlus = options.includePlusInsights ?? true
  const { formatCurrency } = input
  const insights: SmartInsight[] = []

  const overdue = input.dueSoon.filter((item) => item.status === 'Overdue')
  const upcoming = input.dueSoon.filter((item) => item.status !== 'Overdue')
  if (overdue.length > 0) {
    const total = overdue.reduce((sum, item) => sum + item.amount, 0)
    insights.push({
      id: 'overdue-bills',
      tone: 'warning',
      title: 'Overdue bills',
      detail: `${plural(overdue.length, 'bill')} past due, ${formatCurrency(total)} in total.`,
      action: 'bills',
    })
  }
  if (upcoming.length > 0) {
    const total = upcoming.reduce((sum, item) => sum + item.amount, 0)
    insights.push({
      id: 'upcoming-bills',
      tone: 'info',
      title: 'Upcoming bills',
      detail: `${plural(upcoming.length, 'bill')} due in the next 7 days, ${formatCurrency(total)} in total.`,
      action: 'bills',
    })
  }

  if (includePlus && input.targetsOver.length > 0) {
    insights.push({
      id: 'targets-over',
      tone: 'warning',
      title: 'Over a category target',
      detail: `${joinNames(input.targetsOver)} ${input.targetsOver.length === 1 ? 'is' : 'are'} over target this pay period.`,
      action: 'categories',
    })
  } else if (includePlus && input.targetsClose.length > 0) {
    insights.push({
      id: 'targets-close',
      tone: 'info',
      title: 'Close to a target',
      detail: `${joinNames(input.targetsClose)} ${input.targetsClose.length === 1 ? 'is' : 'are'} close to the target you set.`,
      action: 'categories',
    })
  }

  const top = input.spendingSlices[0]
  if (top && input.spendingTotal > 0) {
    const percent = Math.round((top.value / input.spendingTotal) * 100)
    insights.push({
      id: 'top-category',
      tone: 'info',
      title: 'Biggest spending category',
      detail: `${top.label} is ${percent}% of what you have spent this pay period (${formatCurrency(top.value)}).`,
      action: 'categories',
    })
  }

  if (includePlus && input.forecast?.available) {
    if (input.forecast.projectedLeft < 0) {
      insights.push({
        id: 'forecast-shortfall',
        tone: 'warning',
        title: 'Next paycheck is tight',
        detail: `Planned bills could leave you ${formatCurrency(Math.abs(input.forecast.projectedLeft))} short.`,
        action: 'forecast',
      })
    } else if (input.forecast.projectedLeft > 0) {
      insights.push({
        id: 'forecast-cushion',
        tone: 'good',
        title: 'Next paycheck looks covered',
        detail: `About ${formatCurrency(input.forecast.projectedLeft)} would be left after planned bills.`,
        action: 'forecast',
      })
    }
  }

  return insights
    .map((insight, index) => ({ insight, index }))
    .sort((left, right) => TONE_ORDER[left.insight.tone] - TONE_ORDER[right.insight.tone] || left.index - right.index)
    .slice(0, MAX_INSIGHTS)
    .map(({ insight }) => insight)
}
