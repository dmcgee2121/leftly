import { beforeEach, describe, expect, it } from 'vitest'
import { buildLeftlyBackup, loadAccounts, parseLeftlyBackupJson, restoreLeftlyBackup, saveAccounts } from '../src/lib/storage'
import type { Account } from '../src/types/budget'
import { period } from './fixtures'

class FakeStorage {
  values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
}

const checking: Account = { id: 'acct-1', name: 'Chase checking', kind: 'checking', balance: 1250.5, balanceUpdatedOn: '2026-11-30' }
const card: Account = { id: 'acct-2', name: 'Discover', kind: 'credit', balance: 320, balanceUpdatedOn: '2026-11-29' }
const base = () => ({ activeBudgetPeriod: period, bills: [], expenses: [], recurringTemplates: [], payPeriodHistory: [] })

describe('accounts in backups', () => {
  beforeEach(() => {
    Object.assign(globalThis, { window: { localStorage: new FakeStorage() } })
  })

  it('round-trips accounts through a JSON backup and counts them in the summary', () => {
    const backup = buildLeftlyBackup({ ...base(), accounts: [checking, card] })
    expect(backup.summary?.accountCount).toBe(2)
    const parsed = parseLeftlyBackupJson(JSON.stringify(backup))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(restoreLeftlyBackup(parsed.backup)).toEqual({ ok: true })
    expect(loadAccounts()).toEqual([checking, card])
  })

  it('leaves current accounts alone when restoring a backup made before accounts existed', () => {
    saveAccounts([checking])
    const older = buildLeftlyBackup(base())
    expect('accounts' in JSON.parse(JSON.stringify(older))).toBe(false)
    expect(restoreLeftlyBackup(older)).toEqual({ ok: true })
    expect(loadAccounts()).toEqual([checking])
  })

  it('rejects a backup whose accounts field is not a list', () => {
    const broken = { ...buildLeftlyBackup(base()), accounts: 'nope' }
    expect(parseLeftlyBackupJson(JSON.stringify(broken))).toMatchObject({ ok: false })
  })
})
