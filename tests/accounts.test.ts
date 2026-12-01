import { describe, expect, it } from 'vitest'
import { normalizeAccounts, parseBalanceInput, summarizeAccounts } from '../src/lib/accounts'
import type { Account } from '../src/types/budget'

const make = (kind: Account['kind'], balance: number): Account => ({ id: kind + balance, name: kind, kind, balance, balanceUpdatedOn: '2026-11-30' })

describe('summarizeAccounts', () => {
  it('subtracts credit card balances from net worth', () => {
    expect(summarizeAccounts([make('checking', 1200.5), make('savings', 3000), make('credit', 450.25), make('cash', 40)])).toEqual({
      assets: 4240.5,
      debts: 450.25,
      netWorth: 3790.25,
    })
  })
  it('is zero with no accounts', () => {
    expect(summarizeAccounts([])).toEqual({ assets: 0, debts: 0, netWorth: 0 })
  })
})

describe('normalizeAccounts', () => {
  it('keeps valid accounts and drops broken ones', () => {
    const result = normalizeAccounts([
      { id: 'a', name: ' Chase ', kind: 'checking', balance: '12.345', balanceUpdatedOn: '2026-11-30' },
      { id: 'b', name: '', kind: 'savings', balance: 5 },
      { id: 'c', name: 'Card', kind: 'weird', balance: 'abc' },
      { id: 'd', name: 'Wallet', kind: 'unknown', balance: 20 },
      'nonsense',
    ])
    expect(result.map((account) => [account.id, account.name, account.kind, account.balance])).toEqual([
      ['a', 'Chase', 'checking', 12.35],
      ['d', 'Wallet', 'checking', 20],
    ])
  })
  it('returns an empty list for anything that is not a list', () => {
    expect(normalizeAccounts(undefined)).toEqual([])
    expect(normalizeAccounts({})).toEqual([])
  })
})

describe('parseBalanceInput', () => {
  it('accepts plain, comma and dollar formats', () => {
    expect(parseBalanceInput('1,250.50')).toBe(1250.5)
    expect(parseBalanceInput('$40')).toBe(40)
    expect(parseBalanceInput('-15.2')).toBe(-15.2)
  })
  it('rejects text and too many decimals', () => {
    expect(parseBalanceInput('')).toBeNull()
    expect(parseBalanceInput('ten')).toBeNull()
    expect(parseBalanceInput('1.234')).toBeNull()
  })
})

describe('dates', () => {
  it('uses the local calendar day and counts days since', async () => {
    const { localToday, daysSince } = await import('../src/lib/accounts')
    const now = new Date(2026, 10, 30, 23, 30)
    expect(localToday(now)).toBe('2026-11-30')
    expect(daysSince('2026-11-30', now)).toBe(0)
    expect(daysSince('2026-11-20', now)).toBe(10)
    expect(daysSince('', now)).toBeNull()
  })
})
