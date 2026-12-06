import { isNativePlatform } from './native'

/**
 * MASTER SWITCH for Leftly Plus gating. While this is false, every person is treated as having Plus,
 * so nothing is locked anywhere. The entitlement foundation (this file and useEntitlement) ships first;
 * the later gating PRs flip this to true once the locked screens and the purchase flow exist.
 * Do not flip it in a PR that does not also add the upgrade sheet.
 */
export const PLUS_GATING_ENABLED = false

/** Hidden tester toggle (7 taps on the version in Help). Device-only: never part of any backup. */
export const PLUS_DEBUG_KEY = 'leftly.plusDebug'
/** Last-known entitlement, so the app does not flash locked at startup. Device-only: never in any backup. */
export const PLUS_CACHE_KEY = 'leftly.plusCache'

export const ENTITLEMENT_CHANGED_EVENT = 'leftly:entitlement-changed'

export type EntitlementSource = 'web' | 'tester' | 'purchase' | 'none'
export type Entitlement = { isPlus: boolean; source: EntitlementSource }

export function resolveEntitlement(input: {
  isNative: boolean
  buildUnlocked: boolean
  debugOverride: boolean
  purchased: boolean
}): Entitlement {
  if (!input.isNative) return { isPlus: true, source: 'web' }
  if (input.buildUnlocked) return { isPlus: true, source: 'tester' }
  if (input.debugOverride) return { isPlus: true, source: 'tester' }
  if (input.purchased) return { isPlus: true, source: 'purchase' }
  return { isPlus: false, source: 'none' }
}

export function isPlusBuildUnlocked() {
  return import.meta.env.VITE_LEFTLY_PLUS_UNLOCKED === 'true'
}

export function readPlusDebug(): boolean {
  try {
    return window.localStorage.getItem(PLUS_DEBUG_KEY) === 'true'
  } catch {
    return false
  }
}

/** Flips the tester toggle and returns the new value. */
export function togglePlusDebug(): boolean {
  const next = !readPlusDebug()
  try {
    if (next) window.localStorage.setItem(PLUS_DEBUG_KEY, 'true')
    else window.localStorage.removeItem(PLUS_DEBUG_KEY)
  } catch {
    return readPlusDebug()
  }
  try {
    window.dispatchEvent(new Event(ENTITLEMENT_CHANGED_EVENT))
  } catch {
    // Not in a browser: nothing is listening.
  }
  return next
}

export function readCachedEntitlement(): Entitlement | null {
  try {
    const raw = window.localStorage.getItem(PLUS_CACHE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<Entitlement>
    if (typeof value.isPlus !== 'boolean') return null
    const source: EntitlementSource = value.source === 'web' || value.source === 'tester' || value.source === 'purchase' ? value.source : 'none'
    return { isPlus: value.isPlus, source }
  } catch {
    return null
  }
}

export function writeCachedEntitlement(entitlement: Entitlement) {
  try {
    window.localStorage.setItem(PLUS_CACHE_KEY, JSON.stringify(entitlement))
  } catch {
    // Storage unavailable: the value is simply recomputed next launch.
  }
}

/**
 * The entitlement for this device right now. While gating is off, isPlus is always true (source still
 * reports the real reason). The last-known paid purchase is trusted from the cache so a slow billing
 * check never flashes a locked screen at startup.
 */
export function computeEntitlement(options: { gatingEnabled?: boolean; purchased?: boolean } = {}): Entitlement {
  const gatingEnabled = options.gatingEnabled ?? PLUS_GATING_ENABLED
  const cached = readCachedEntitlement()
  const resolved = resolveEntitlement({
    isNative: isNativePlatform(),
    buildUnlocked: isPlusBuildUnlocked(),
    debugOverride: readPlusDebug(),
    // Placeholder until Google Play billing lands: only a cached purchase counts.
    purchased: options.purchased ?? (cached?.source === 'purchase' && cached.isPlus),
  })
  return gatingEnabled ? resolved : { isPlus: true, source: resolved.source }
}
