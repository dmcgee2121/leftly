import { describe, expect, it } from 'vitest'
import { buildSmartInsights, isPlusInsight, type SmartInsightInput } from '../src/lib/smartInsights'

const money = (value: number) => `$${value.toFixed(2)}`
const base: SmartInsightInput = {
  dueSoon: [],
  spendingSlices: [],
  spendingTotal: 0,
  targetsOver: [],
  targetsClose: [],
  forecast: null,
  formatCurrency: money,
}

describe('buildSmartInsights', () => {
  it('returns nothing when there is nothing to say', () => {
    expect(buildSmartInsights(base)).toEqual([])
  })

  it('sums overdue and upcoming bills separately and puts warnings first', () => {
    const insights = buildSmartInsights({
      ...base,
      dueSoon: [
        { status: 'Due today', amount: 100 },
        { status: 'Due in next 7 days', amount: 50.5 },
        { status: 'Overdue', amount: 20 },
      ],
    })
    expect(insights.map((item) => item.id)).toEqual(['overdue-bills', 'upcoming-bills'])
    expect(insights[0].detail).toBe('1 bill past due, $20.00 in total.')
    expect(insights[1].detail).toBe('2 bills due in the next 7 days, $150.50 in total.')
  })

  it('reports over-target categories before close ones, never both', () => {
    const over = buildSmartInsights({ ...base, targetsOver: ['Food', 'Fun', 'Gas'], targetsClose: ['Rent'] })
    expect(over).toHaveLength(1)
    expect(over[0]).toMatchObject({ id: 'targets-over', tone: 'warning' })
    expect(over[0].detail).toContain('Food, Fun and 1 more are over target')
    const close = buildSmartInsights({ ...base, targetsClose: ['Rent'] })
    expect(close[0]).toMatchObject({ id: 'targets-close' })
    expect(close[0].detail).toContain('Rent is close')
  })

  it('names the top spending category with its share', () => {
    const [insight] = buildSmartInsights({ ...base, spendingSlices: [{ label: 'Housing', value: 600 }, { label: 'Food', value: 200 }], spendingTotal: 800 })
    expect(insight.detail).toContain('Housing is 75%')
  })

  it('flags a shortfall as a warning and a cushion as good news', () => {
    const short = buildSmartInsights({ ...base, forecast: { available: true, projectedLeft: -45 } })
    expect(short[0]).toMatchObject({ id: 'forecast-shortfall', tone: 'warning', action: 'forecast' })
    expect(short[0].detail).toContain('$45.00 short')
    const good = buildSmartInsights({ ...base, forecast: { available: true, projectedLeft: 300 } })
    expect(good[0]).toMatchObject({ id: 'forecast-cushion', tone: 'good' })
    expect(buildSmartInsights({ ...base, forecast: { available: false, projectedLeft: 300 } })).toEqual([])
  })

  it('shows at most four insights, most urgent first', () => {
    const insights = buildSmartInsights({
      ...base,
      dueSoon: [{ status: 'Overdue', amount: 10 }, { status: 'Due today', amount: 5 }],
      spendingSlices: [{ label: 'Food', value: 10 }],
      spendingTotal: 10,
      targetsOver: ['Food'],
      forecast: { available: true, projectedLeft: 100 },
    })
    expect(insights).toHaveLength(4)
    expect(insights[0].tone).toBe('warning')
    expect(insights[insights.length - 1].tone).not.toBe('warning')
  })

  it('without Plus, drops forecast and target insights but keeps overdue, due-soon and top-category', () => {
    const input: SmartInsightInput = {
      ...base,
      dueSoon: [{ status: 'Overdue', amount: 10 }, { status: 'Due today', amount: 5 }],
      spendingSlices: [{ label: 'Food', value: 10 }],
      spendingTotal: 10,
      targetsOver: ['Food'],
      targetsClose: ['Gas'],
      forecast: { available: true, projectedLeft: -20 },
    }
    const all = buildSmartInsights(input)
    expect(all.some(isPlusInsight)).toBe(true)
    const free = buildSmartInsights(input, { includePlusInsights: false })
    expect(free.map((insight) => insight.id)).toEqual(['overdue-bills', 'upcoming-bills', 'top-category'])
    expect(free.some(isPlusInsight)).toBe(false)
  })

  it('classifies exactly the forecast and target insight ids as Plus', () => {
    for (const id of ['targets-over', 'targets-close', 'forecast-shortfall', 'forecast-cushion']) expect(isPlusInsight({ id })).toBe(true)
    for (const id of ['overdue-bills', 'upcoming-bills', 'top-category']) expect(isPlusInsight({ id })).toBe(false)
  })
})
