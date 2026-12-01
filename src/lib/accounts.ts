import type { Account, AccountKind } from '../types/budget'

export const ACCOUNT_KINDS: Array<{ value: AccountKind; label: string }> = [
  { value: 'checking', label: 'Checking' },
  { value: 'savings', label: 'Savings' },
  { value: 'credit', label: 'Credit card' },
  { value: 'cash', label: 'Cash' },
]

export function getAccountKindLabel(kind: AccountKind) {
  return ACCOUNT_KINDS.find((option) => option.value === kind)?.label ?? 'Account'
}

/** Credit cards hold money owed; everything else holds money you have. */
export function isDebtAccount(account: Pick<Account, 'kind'>) {
  return account.kind === 'credit'
}

function roundCents(value: number) {
  return Math.round(value * 100) / 100
}

export function summarizeAccounts(accounts: Account[]) {
  let assets = 0
  let debts = 0
  for (const account of accounts) {
    if (isDebtAccount(account)) debts += account.balance
    else assets += account.balance
  }
  return { assets: roundCents(assets), debts: roundCents(debts), netWorth: roundCents(assets - debts) }
}

function isAccountKind(value: unknown): value is AccountKind {
  return value === 'checking' || value === 'savings' || value === 'credit' || value === 'cash'
}

export function normalizeAccount(value: unknown): Account | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  const balance = Number(raw.balance)
  if (!name || !Number.isFinite(balance)) return null
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    name,
    kind: isAccountKind(raw.kind) ? raw.kind : 'checking',
    balance: roundCents(balance),
    balanceUpdatedOn: typeof raw.balanceUpdatedOn === 'string' ? raw.balanceUpdatedOn : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
  }
}

export function normalizeAccounts(value: unknown): Account[] {
  if (!Array.isArray(value)) return []
  return value.map(normalizeAccount).filter((account): account is Account => account !== null)
}

/** Parse a balance typed by a person: "1,250.50" or "-40". Returns null when it is not a usable amount. */
export function parseBalanceInput(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null
  return roundCents(Number(cleaned))
}

/** Today's date on the phone's own calendar (not UTC), as YYYY-MM-DD. */
export function localToday(now: Date = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Whole days between a YYYY-MM-DD date and today; null if the date is missing or invalid. */
export function daysSince(date: string, now: Date = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const then = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today - then) / 86_400_000)
}

/** A balance older than this many days is flagged so it gets refreshed. */
export const STALE_BALANCE_DAYS = 7
