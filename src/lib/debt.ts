// Debt payoff planner (LFT-038). Enter each debt's balance, yearly interest rate and minimum payment,
// choose how much extra you can pay each month, and see when you would be debt free. This is a plan on
// paper: it does not make payments or change your budget. Interest is simple monthly (APR / 12).

export type Debt = {
  id: string
  name: string
  balance: number
  /** Yearly interest rate as a percent, like 22.99. */
  apr: number
  minPayment: number
  createdAt: string
}

export type PayoffStrategy = 'avalanche' | 'snowball'

export const PAYOFF_STRATEGIES: Array<{ value: PayoffStrategy; label: string; helper: string }> = [
  { value: 'avalanche', label: 'Highest interest first', helper: 'Pays the least interest overall.' },
  { value: 'snowball', label: 'Smallest balance first', helper: 'Clears debts quickly for quick wins.' },
]

const MAX_MONTHS = 600

function toCents(value: number) {
  return Math.round(value * 100)
}

function fromCents(value: number) {
  return Math.round(value) / 100
}

export function parseDebtAmount(text: string, options: { allowZero?: boolean } = {}): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(cleaned)) return null
  const value = fromCents(toCents(Number(cleaned)))
  if (value === 0) return options.allowZero ? 0 : null
  return value
}

export function parseApr(text: string): number | null {
  const cleaned = text.replace(/[%\s]/g, '')
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) return null
  const value = Number(cleaned)
  return value >= 0 && value <= 100 ? Math.round(value * 100) / 100 : null
}

export type PayoffStep = { id: string; name: string; month: number }

export type PayoffPlan = {
  /** False if the money available can never clear the debts (payments too small for the interest). */
  feasible: boolean
  months: number
  totalInterest: number
  totalPaid: number
  order: PayoffStep[]
}

function priority(debts: Debt[], strategy: PayoffStrategy) {
  return [...debts].sort((a, b) =>
    strategy === 'avalanche'
      ? b.apr - a.apr || a.balance - b.balance || a.name.localeCompare(b.name)
      : a.balance - b.balance || b.apr - a.apr || a.name.localeCompare(b.name),
  )
}

/**
 * Month-by-month simulation. Every month each debt gets its minimum; the extra money, plus the minimums
 * of debts already paid off, goes to the first debt in the strategy's order.
 */
/** With `rollover: false` every debt only ever gets its own minimum (no extra, no freed-up payments), the plain baseline to compare against. */
export function simulatePayoff(
  debts: Debt[],
  strategy: PayoffStrategy,
  extraMonthly: number,
  { rollover = true }: { rollover?: boolean } = {},
): PayoffPlan {
  const active = debts.filter((debt) => debt.balance > 0)
  if (active.length === 0) return { feasible: true, months: 0, totalInterest: 0, totalPaid: 0, order: [] }
  const ordered = priority(active, strategy)
  const balances = new Map(ordered.map((debt) => [debt.id, toCents(debt.balance)]))
  const monthlyBudget = ordered.reduce((sum, debt) => sum + toCents(debt.minPayment), 0) + Math.max(0, toCents(extraMonthly))
  const order: PayoffStep[] = []
  let totalInterest = 0
  let totalPaid = 0

  for (let month = 1; month <= MAX_MONTHS; month += 1) {
    for (const debt of ordered) {
      const balance = balances.get(debt.id) ?? 0
      if (balance > 0) {
        const interest = Math.round((balance * debt.apr) / 1200)
        balances.set(debt.id, balance + interest)
        totalInterest += interest
      }
    }
    let available = monthlyBudget
    // Minimums first.
    for (const debt of ordered) {
      const balance = balances.get(debt.id) ?? 0
      if (balance <= 0) continue
      const pay = Math.min(balance, toCents(debt.minPayment), available)
      balances.set(debt.id, balance - pay)
      available -= pay
      totalPaid += pay
    }
    // Everything left goes to the priority debt, then the next one.
    for (const debt of rollover ? ordered : []) {
      const balance = balances.get(debt.id) ?? 0
      if (balance <= 0 || available <= 0) continue
      const pay = Math.min(balance, available)
      balances.set(debt.id, balance - pay)
      available -= pay
      totalPaid += pay
    }
    for (const debt of ordered) {
      if ((balances.get(debt.id) ?? 0) <= 0 && !order.some((step) => step.id === debt.id)) {
        order.push({ id: debt.id, name: debt.name, month })
      }
    }
    if (order.length === ordered.length) {
      return { feasible: true, months: month, totalInterest: fromCents(totalInterest), totalPaid: fromCents(totalPaid), order }
    }
  }
  return { feasible: false, months: MAX_MONTHS, totalInterest: fromCents(totalInterest), totalPaid: fromCents(totalPaid), order }
}

export function summarizeDebts(debts: Debt[]) {
  const balance = fromCents(debts.reduce((sum, debt) => sum + toCents(debt.balance), 0))
  const minPayments = fromCents(debts.reduce((sum, debt) => sum + toCents(debt.minPayment), 0))
  return { count: debts.length, balance, minPayments }
}

/** The month a plan ends, as a label like "Mar 2028", counting from today's month. */
export function payoffMonthLabel(months: number, now: Date = new Date()) {
  const target = new Date(now.getFullYear(), now.getMonth() + months, 1)
  return target.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

export function formatDuration(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts = [] as string[]
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`)
  if (rest > 0 || years === 0) parts.push(`${rest} ${rest === 1 ? 'month' : 'months'}`)
  return parts.join(' ')
}

export function normalizeDebts(value: unknown): Debt[] {
  if (!Array.isArray(value)) return []
  const debts: Debt[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    const balance = Number(raw.balance)
    const apr = Number(raw.apr)
    const minPayment = Number(raw.minPayment)
    if (!name || !Number.isFinite(balance) || balance <= 0) continue
    debts.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
      name,
      balance: fromCents(toCents(balance)),
      apr: Number.isFinite(apr) && apr >= 0 && apr <= 100 ? apr : 0,
      minPayment: Number.isFinite(minPayment) && minPayment > 0 ? fromCents(toCents(minPayment)) : 0,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    })
  }
  return debts
}
