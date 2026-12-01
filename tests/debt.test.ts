import { describe, expect, it } from 'vitest'
import { formatDuration, normalizeDebts, parseApr, parseDebtAmount, simulatePayoff, summarizeDebts, type Debt } from '../src/lib/debt'

const debt = (over: Partial<Debt>): Debt => ({ id: 'd', name: 'Card', balance: 1000, apr: 0, minPayment: 100, createdAt: '2026-01-01T00:00:00.000Z', ...over })

describe('parsing', () => {
  it('parses money and APR', () => {
    expect(parseDebtAmount('$1,200.50')).toBe(1200.5)
    expect(parseDebtAmount('0')).toBeNull()
    expect(parseDebtAmount('0', { allowZero: true })).toBe(0)
    expect(parseApr('22.99%')).toBe(22.99)
    expect(parseApr('0')).toBe(0)
    expect(parseApr('150')).toBeNull()
    expect(parseApr('abc')).toBeNull()
  })
})

describe('simulatePayoff', () => {
  it('pays a zero-interest debt in balance / payment months', () => {
    const plan = simulatePayoff([debt({})], 'avalanche', 0)
    expect(plan).toMatchObject({ feasible: true, months: 10, totalInterest: 0, totalPaid: 1000 })
    expect(plan.order).toEqual([{ id: 'd', name: 'Card', month: 10 }])
  })
  it('charges monthly interest', () => {
    // 12% APR = 1% a month. $1000 with $100/month: known to take 11 months.
    const plan = simulatePayoff([debt({ apr: 12 })], 'avalanche', 0)
    expect(plan.months).toBe(11)
    expect(plan.totalInterest).toBeGreaterThan(50)
    expect(plan.totalInterest).toBeLessThan(70)
  })
  it('extra money shortens the plan and saves interest', () => {
    const base = simulatePayoff([debt({ apr: 20 })], 'avalanche', 0)
    const faster = simulatePayoff([debt({ apr: 20 })], 'avalanche', 100)
    expect(faster.months).toBeLessThan(base.months)
    expect(faster.totalInterest).toBeLessThan(base.totalInterest)
  })
  it('avalanche costs no more interest than snowball, and orders differ', () => {
    const debts = [
      debt({ id: 'small', name: 'Small', balance: 300, apr: 5, minPayment: 25 }),
      debt({ id: 'big', name: 'Big', balance: 3000, apr: 24, minPayment: 80 }),
    ]
    const avalanche = simulatePayoff(debts, 'avalanche', 100)
    const snowball = simulatePayoff(debts, 'snowball', 100)
    expect(avalanche.totalInterest).toBeLessThanOrEqual(snowball.totalInterest)
    expect(snowball.order[0].id).toBe('small')
    expect(avalanche.feasible && snowball.feasible).toBe(true)
  })
  it('rolls freed-up minimums into the next debt', () => {
    const debts = [debt({ id: 'a', name: 'A', balance: 100, minPayment: 50 }), debt({ id: 'b', name: 'B', balance: 500, minPayment: 50 })]
    const plan = simulatePayoff(debts, 'snowball', 0)
    expect(plan.order.map((step) => step.id)).toEqual(['a', 'b'])
    // A is gone in 2 months; B then gets the full $100: 500 - 2*50 = 400 left, 4 more months.
    expect(plan.months).toBe(6)
  })
  it('reports when payments cannot beat the interest', () => {
    const plan = simulatePayoff([debt({ balance: 10000, apr: 30, minPayment: 50 })], 'avalanche', 0)
    expect(plan.feasible).toBe(false)
  })
  it('handles no debts', () => {
    expect(simulatePayoff([], 'avalanche', 50)).toMatchObject({ feasible: true, months: 0 })
  })
})

describe('helpers', () => {
  it('summarizes and formats', () => {
    expect(summarizeDebts([debt({ balance: 500, minPayment: 25 }), debt({ id: 'e', balance: 250.5, minPayment: 10 })])).toEqual({ count: 2, balance: 750.5, minPayments: 35 })
    expect(formatDuration(14)).toBe('1 year 2 months')
    expect(formatDuration(12)).toBe('1 year')
    expect(formatDuration(5)).toBe('5 months')
  })
  it('drops unreadable debts and fills defaults', () => {
    const result = normalizeDebts([{ name: ' Visa ', balance: '500', apr: 'x', minPayment: '25' }, { name: '', balance: 5 }, { name: 'Z', balance: 0 }, null])
    expect(result).toEqual([expect.objectContaining({ name: 'Visa', balance: 500, apr: 0, minPayment: 25 })])
    expect(normalizeDebts('nope')).toEqual([])
  })
})

describe('minimums-only baseline', () => {
  const debts = [
    { id: 'a', name: 'Small', balance: 100, apr: 0, minPayment: 50, createdAt: '' },
    { id: 'b', name: 'Big', balance: 1000, apr: 24, minPayment: 30, createdAt: '' },
  ]
  it('does not roll freed-up minimums into other debts', () => {
    const baseline = simulatePayoff(debts, 'avalanche', 0, { rollover: false })
    const rolled = simulatePayoff(debts, 'avalanche', 0)
    expect(baseline.totalInterest).toBeGreaterThan(rolled.totalInterest)
    expect(baseline.totalInterest).toBeCloseTo(664.43, 0)
  })
})
