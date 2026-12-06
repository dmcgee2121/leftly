import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nativeState = { isNative: false }
vi.mock('../src/lib/native', () => ({ isNativePlatform: () => nativeState.isNative }))
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get: vi.fn(), set: vi.fn() } }))

import {
  PLUS_CACHE_KEY, PLUS_DEBUG_KEY, PLUS_GATING_ENABLED, PLUS_TEST_LOCK_KEY, computeEntitlement, readPlusDebug, resolveEntitlement, togglePlusDebug,
} from '../src/lib/entitlement'
import { buildEmergencyBackupFile } from '../src/lib/emergencyBackup'
import { collectLeftlyEntries } from '../src/lib/durableStore'
import { buildLeftlyBackup, restoreLeftlyBackup, serializeLeftlyBackup } from '../src/lib/storage'
import { period } from './fixtures'

class FakeStorage {
  values = new Map<string, string>()
  get length() { return this.values.size }
  key(index: number) { return [...this.values.keys()][index] ?? null }
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
  removeItem(key: string) { this.values.delete(key) }
}

const base = { isNative: true, buildUnlocked: false, debugOverride: false, purchased: false }

describe('resolveEntitlement', () => {
  it('web and PWA are always Plus', () => {
    expect(resolveEntitlement({ ...base, isNative: false })).toEqual({ isPlus: true, source: 'web' })
  })
  it('native with nothing unlocked is not Plus', () => {
    expect(resolveEntitlement(base)).toEqual({ isPlus: false, source: 'none' })
  })
  it('native tester build flag unlocks', () => {
    expect(resolveEntitlement({ ...base, buildUnlocked: true })).toEqual({ isPlus: true, source: 'tester' })
  })
  it('native debug override unlocks', () => {
    expect(resolveEntitlement({ ...base, debugOverride: true })).toEqual({ isPlus: true, source: 'tester' })
  })
  it('native purchase unlocks', () => {
    expect(resolveEntitlement({ ...base, purchased: true })).toEqual({ isPlus: true, source: 'purchase' })
  })
  it('tester sources win over purchase', () => {
    expect(resolveEntitlement({ ...base, buildUnlocked: true, purchased: true }).source).toBe('tester')
  })
})

describe('computeEntitlement and the master switch', () => {
  beforeEach(() => {
    Object.assign(globalThis, { window: { localStorage: new FakeStorage(), dispatchEvent: () => true } })
    nativeState.isNative = true
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    nativeState.isNative = false
  })

  it('ships with gating off', () => {
    expect(PLUS_GATING_ENABLED).toBe(false)
  })
  it('forces unlocked on a native build while gating is off', () => {
    expect(computeEntitlement().isPlus).toBe(true)
  })
  it('locks a plain native build when gating is on', () => {
    expect(computeEntitlement({ gatingEnabled: true })).toEqual({ isPlus: false, source: 'none' })
  })
  it('honors the build flag and debug toggle when gating is on', () => {
    vi.stubEnv('VITE_LEFTLY_PLUS_UNLOCKED', 'true')
    expect(computeEntitlement({ gatingEnabled: true })).toEqual({ isPlus: true, source: 'tester' })
    vi.unstubAllEnvs()
    expect(togglePlusDebug()).toBe(true)
    expect(computeEntitlement({ gatingEnabled: true })).toEqual({ isPlus: true, source: 'tester' })
    expect(togglePlusDebug()).toBe(false)
    expect(readPlusDebug()).toBe(false)
    expect(computeEntitlement({ gatingEnabled: true }).isPlus).toBe(false)
  })
  it('survives unavailable storage', () => {
    Object.assign(globalThis, { window: { localStorage: { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } } } })
    expect(readPlusDebug()).toBe(false)
    expect(() => togglePlusDebug()).not.toThrow()
    expect(computeEntitlement({ gatingEnabled: true }).isPlus).toBe(false)
  })
})

describe('entitlement is never part of a backup', () => {
  const params = { activeBudgetPeriod: period, bills: [], expenses: [], recurringTemplates: [], payPeriodHistory: [] }
  let storage: FakeStorage
  beforeEach(() => {
    storage = new FakeStorage()
    Object.assign(globalThis, { window: { localStorage: storage, dispatchEvent: () => true } })
  })

  it('backup JSON has no entitlement or plus keys', () => {
    storage.setItem(PLUS_DEBUG_KEY, 'true')
    storage.setItem(PLUS_CACHE_KEY, JSON.stringify({ isPlus: true, source: 'purchase' }))
    const json = serializeLeftlyBackup(buildLeftlyBackup(params))
    expect(json.toLowerCase()).not.toMatch(/entitle|plus/)
  })
  it('the saved phone copy skips the entitlement keys', () => {
    storage.setItem(PLUS_DEBUG_KEY, 'true')
    storage.setItem(PLUS_CACHE_KEY, '{}')
    storage.setItem('leftly.bills', '[]')
    expect(Object.keys(collectLeftlyEntries(storage))).toEqual(['leftly.bills'])
  })
  it('the emergency backup skips the entitlement keys', () => {
    storage.setItem(PLUS_DEBUG_KEY, 'true')
    storage.setItem(PLUS_CACHE_KEY, '{"isPlus":true}')
    storage.setItem('leftly.bills', '[]')
    const { content } = buildEmergencyBackupFile(new Date(2026, 11, 5))
    expect(Object.keys(JSON.parse(content).emergencyRaw.entries)).toEqual(['leftly.bills'])
    expect(content.toLowerCase()).not.toMatch(/entitle|plusdebug|pluscache/)
  })
  it('restoring a backup leaves entitlement alone', () => {
    storage.setItem(PLUS_DEBUG_KEY, 'true')
    const cache = JSON.stringify({ isPlus: true, source: 'purchase' })
    storage.setItem(PLUS_CACHE_KEY, cache)
    expect(restoreLeftlyBackup(buildLeftlyBackup(params))).toEqual({ ok: true })
    expect(storage.getItem(PLUS_DEBUG_KEY)).toBe('true')
    expect(storage.getItem(PLUS_CACHE_KEY)).toBe(cache)
  })
})

describe('test-only lock and backups', () => {
  const params = { activeBudgetPeriod: period, bills: [], expenses: [], recurringTemplates: [], payPeriodHistory: [] }
  let storage: FakeStorage
  beforeEach(() => {
    storage = new FakeStorage()
    Object.assign(globalThis, { window: { localStorage: storage, dispatchEvent: () => true } })
  })

  it('the test lock only locks, and only when set to true', () => {
    expect(computeEntitlement().isPlus).toBe(true)
    storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
    expect(computeEntitlement()).toEqual({ isPlus: false, source: 'none' })
    storage.setItem(PLUS_TEST_LOCK_KEY, 'false')
    expect(computeEntitlement().isPlus).toBe(true)
  })
  it('the test lock is never saved in any backup or phone copy', () => {
    storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
    storage.setItem('leftly.bills', '[]')
    expect(Object.keys(collectLeftlyEntries(storage))).toEqual(['leftly.bills'])
    const { content } = buildEmergencyBackupFile(new Date(2026, 11, 5))
    expect(Object.keys(JSON.parse(content).emergencyRaw.entries)).toEqual(['leftly.bills'])
    expect(serializeLeftlyBackup(buildLeftlyBackup(params)).toLowerCase()).not.toMatch(/plus|lock/)
  })
  it('a backup built while locked equals one built while unlocked, and restoring keeps the lock state', () => {
    // Freeze the clock so exportedAt (and any other time-based field) is identical in both builds; compare the raw text, nothing stripped.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T12:00:00.000Z'))
    try {
      const unlocked = serializeLeftlyBackup(buildLeftlyBackup({ ...params, expenses: [] }))
      storage.setItem(PLUS_TEST_LOCK_KEY, 'true')
      const locked = serializeLeftlyBackup(buildLeftlyBackup({ ...params, expenses: [] }))
      expect(locked).toBe(unlocked)
    } finally {
      vi.useRealTimers()
    }
    expect(restoreLeftlyBackup(buildLeftlyBackup(params))).toEqual({ ok: true })
    expect(storage.getItem(PLUS_TEST_LOCK_KEY)).toBe('true')
    expect(computeEntitlement().isPlus).toBe(false)
  })
})
