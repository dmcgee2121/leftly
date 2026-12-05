import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getSaveFailed, reportSaveResult, resetSaveStatusForTests, subscribeSaveStatus } from '../src/lib/saveStatus'
import { msUntilNextLocalDay } from '../src/hooks/useLocalToday'
import { localToday } from '../src/lib/accounts'
import { clearSetupDraft, saveBills, saveExpenses, saveSetupDraft } from '../src/lib/storage'
import { buildEmergencyBackupFile } from '../src/lib/emergencyBackup'
import { parseLeftlyBackupJson } from '../src/lib/storage'

class FakeStorage {
  values = new Map<string, string>()
  failWrites = false
  get length() { return this.values.size }
  key(index: number) { return Array.from(this.values.keys())[index] ?? null }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError')
    this.values.set(key, value)
  }
  removeItem(key: string) { this.values.delete(key) }
}

describe('today refresh helpers', () => {
  it('waits until just after the next local midnight', () => {
    const now = new Date(2026, 11, 5, 23, 59, 0)
    expect(msUntilNextLocalDay(now)).toBe(61_000)
    expect(localToday(new Date(now.getTime() + msUntilNextLocalDay(now)))).toBe('2026-12-06')
  })

  it('never waits less than one second', () => {
    expect(msUntilNextLocalDay(new Date(2026, 11, 5, 23, 59, 59, 999))).toBeGreaterThanOrEqual(1000)
  })
})

describe('save failure status', () => {
  let storage: FakeStorage
  beforeEach(() => {
    resetSaveStatusForTests()
    storage = new FakeStorage()
    Object.assign(globalThis, { window: { localStorage: storage } })
  })
  afterEach(() => resetSaveStatusForTests())

  it('flags a failed save, does not repeat notifications, and clears after a good save', () => {
    const listener = vi.fn()
    subscribeSaveStatus(listener)
    expect(getSaveFailed()).toBe(false)

    storage.failWrites = true
    saveBills([])
    saveExpenses([])
    expect(getSaveFailed()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    storage.failWrites = false
    saveBills([])
    expect(getSaveFailed()).toBe(true)
    saveExpenses([])
    expect(getSaveFailed()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('stays failed until the SAME key saves again, even if other keys save fine', () => {
    storage.failWrites = true
    saveBills([])
    expect(getSaveFailed()).toBe(true)

    storage.failWrites = false
    saveExpenses([])
    expect(getSaveFailed()).toBe(true)

    saveBills([])
    expect(getSaveFailed()).toBe(false)
  })

  it('clears a failed key when that key is deleted, but stays failed if the delete fails', () => {
    storage.failWrites = true
    saveSetupDraft({ a: 1 })
    expect(getSaveFailed()).toBe(true)

    storage.failWrites = false
    clearSetupDraft()
    expect(getSaveFailed()).toBe(false)

    storage.failWrites = true
    saveSetupDraft({ a: 2 })
    expect(getSaveFailed()).toBe(true)
    storage.removeItem = () => {
      throw new Error('cannot remove')
    }
    clearSetupDraft()
    expect(getSaveFailed()).toBe(true)
  })

  it('reportSaveResult is a no-op when nothing changes', () => {
    const listener = vi.fn()
    subscribeSaveStatus(listener)
    reportSaveResult('a', true)
    expect(listener).not.toHaveBeenCalled()
  })
})

describe('emergency backup', () => {
  it('builds a real Leftly backup from saved data without changing storage', () => {
    const storage = new FakeStorage()
    Object.assign(globalThis, { window: { localStorage: storage } })
    storage.values.set('leftly.bills', JSON.stringify([]))
    const before = JSON.stringify(Array.from(storage.values.entries()))
    const file = buildEmergencyBackupFile(new Date(2026, 11, 5))
    expect(file.filename).toBe('leftly-backup-2026-12-05.json')
    expect(parseLeftlyBackupJson(file.content).ok).toBe(true)
    expect(JSON.stringify(Array.from(storage.values.entries()))).toBe(before)
  })
})
