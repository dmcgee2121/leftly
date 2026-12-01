import { describe, expect, it } from 'vitest'
import { applyContribution, goalPace, goalProgress, goalRemaining, isGoalReached, normalizeGoals, parseGoalAmount, summarizeGoals, type SavingsGoal } from '../src/lib/goals'

const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({ id: 'g', name: 'Trip', target: 1000, saved: 250, createdAt: '2026-01-01T00:00:00.000Z', ...over })

describe('amounts and progress', () => {
  it('parses money', () => {
    expect(parseGoalAmount('$1,200.50')).toBe(1200.5)
    expect(parseGoalAmount('0')).toBeNull()
    expect(parseGoalAmount('0', { allowZero: true })).toBe(0)
    expect(parseGoalAmount('-5')).toBeNull()
    expect(parseGoalAmount('abc')).toBeNull()
  })
  it('computes progress, remaining and reached', () => {
    expect(goalProgress(goal())).toBe(25)
    expect(goalProgress(goal({ saved: 5000 }))).toBe(100)
    expect(goalRemaining(goal())).toBe(750)
    expect(goalRemaining(goal({ saved: 1200 }))).toBe(0)
    expect(isGoalReached(goal({ saved: 1000 }))).toBe(true)
    expect(isGoalReached(goal())).toBe(false)
  })
  it('adds and withdraws without going below zero', () => {
    expect(applyContribution(goal(), 50.25).saved).toBe(300.25)
    expect(applyContribution(goal(), -1000).saved).toBe(0)
  })
})

describe('goalPace', () => {
  it('has no pace without a date, and flags reached or past-due goals', () => {
    expect(goalPace(goal(), 'biweekly', '2026-12-01').status).toBe('no-date')
    expect(goalPace(goal({ saved: 1000, targetDate: '2027-01-01' }), 'biweekly', '2026-12-01').status).toBe('reached')
    expect(goalPace(goal({ targetDate: '2026-11-01' }), 'biweekly', '2026-12-01').status).toBe('past-due')
  })
  it('spreads what is left over the time and paychecks remaining', () => {
    const pace = goalPace(goal({ saved: 0, targetDate: '2027-12-01' }), 'biweekly', '2026-12-01')
    expect(pace.status).toBe('on-pace')
    expect(pace.perMonth).toBeCloseTo(1000 / 12, 0)
    expect(pace.perPaycheck).toBeCloseTo(1000 / 26, 0)
    expect(goalPace(goal({ targetDate: '2027-12-01' }), null, '2026-12-01').perPaycheck).toBeUndefined()
  })
  it('never asks for more than what is left when the date is very close', () => {
    const pace = goalPace(goal({ saved: 900, targetDate: '2026-12-03' }), 'weekly', '2026-12-01')
    expect(pace.perMonth).toBeLessThanOrEqual(100)
    expect(pace.perPaycheck).toBeLessThanOrEqual(100)
  })
})

describe('summary and storage', () => {
  it('summarizes all goals', () => {
    const summary = summarizeGoals([goal(), goal({ id: 'h', target: 500, saved: 500 })])
    expect(summary).toMatchObject({ count: 2, reachedCount: 1, saved: 750, target: 1500, percent: 50 })
    expect(summarizeGoals([]).percent).toBe(0)
  })
  it('drops unreadable goals and fills defaults', () => {
    const result = normalizeGoals([{ name: ' Car ', target: '5000', saved: '-3', targetDate: 'soon' }, { name: '', target: 5 }, { name: 'X', target: 0 }, null])
    expect(result).toEqual([expect.objectContaining({ name: 'Car', target: 5000, saved: 0, targetDate: undefined })])
    expect(normalizeGoals('nope')).toEqual([])
  })
})
