// Savings goals (LFT-030). A goal is a name, a target amount and how much has been put aside so far.
// Like Subscriptions this is a tracker: it does not move money or change the paycheck budget.

import { daysUntil } from './subscriptions'
import { localToday } from './accounts'
import type { PayCadence } from '../types/budget'

export type SavingsGoal = {
  id: string
  name: string
  target: number
  saved: number
  /** Optional finish-by date (YYYY-MM-DD). */
  targetDate?: string
  createdAt: string
}

function roundCents(value: number) {
  return Math.round(value * 100) / 100
}

export function parseGoalAmount(text: string, options: { allowZero?: boolean } = {}): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) return null
  const value = roundCents(Number(cleaned))
  if (value === 0) return options.allowZero ? 0 : null
  return value
}

export function goalProgress(goal: Pick<SavingsGoal, 'target' | 'saved'>) {
  if (goal.target <= 0) return 0
  return Math.max(0, Math.min(100, (goal.saved / goal.target) * 100))
}

export function goalRemaining(goal: Pick<SavingsGoal, 'target' | 'saved'>) {
  return roundCents(Math.max(0, goal.target - goal.saved))
}

export function isGoalReached(goal: Pick<SavingsGoal, 'target' | 'saved'>) {
  return goal.saved >= goal.target
}

/** Add (or take out, with a negative number) money. Never goes below zero. */
export function applyContribution(goal: SavingsGoal, delta: number): SavingsGoal {
  return { ...goal, saved: roundCents(Math.max(0, goal.saved + delta)) }
}

const PAYCHECKS_PER_YEAR: Record<PayCadence, number> = { weekly: 52, biweekly: 26, monthly: 12 }

export type GoalPace = { status: 'reached' | 'no-date' | 'past-due' | 'on-pace'; perPaycheck?: number; perMonth?: number; daysLeft?: number }

/** What it takes to finish by the goal's date. Plain division, no interest. */
export function goalPace(goal: SavingsGoal, cadence: PayCadence | null, today: string = localToday()): GoalPace {
  if (isGoalReached(goal)) return { status: 'reached' }
  if (!goal.targetDate) return { status: 'no-date' }
  const days = daysUntil(goal.targetDate, today)
  if (days === null) return { status: 'no-date' }
  if (days <= 0) return { status: 'past-due', daysLeft: days }
  const remaining = goalRemaining(goal)
  const months = Math.max(days / 30.4375, 1 / 30.4375)
  const perMonth = roundCents(remaining / Math.max(months, 1))
  const paychecks = cadence ? Math.max(1, Math.round((days / 365.25) * PAYCHECKS_PER_YEAR[cadence])) : null
  return {
    status: 'on-pace',
    daysLeft: days,
    perMonth,
    ...(paychecks !== null ? { perPaycheck: roundCents(remaining / paychecks) } : {}),
  }
}

export function summarizeGoals(goals: SavingsGoal[]) {
  const saved = roundCents(goals.reduce((sum, goal) => sum + goal.saved, 0))
  const target = roundCents(goals.reduce((sum, goal) => sum + goal.target, 0))
  return {
    count: goals.length,
    reachedCount: goals.filter(isGoalReached).length,
    saved,
    target,
    percent: target > 0 ? Math.max(0, Math.min(100, (saved / target) * 100)) : 0,
  }
}

export function normalizeGoals(value: unknown): SavingsGoal[] {
  if (!Array.isArray(value)) return []
  const goals: SavingsGoal[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    const target = Number(raw.target)
    const saved = Number(raw.saved)
    if (!name || !Number.isFinite(target) || target <= 0) continue
    goals.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
      name,
      target: roundCents(target),
      saved: Number.isFinite(saved) && saved > 0 ? roundCents(saved) : 0,
      targetDate: typeof raw.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.targetDate) ? raw.targetDate : undefined,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    })
  }
  return goals
}
