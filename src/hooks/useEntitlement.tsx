import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { UpgradeSheet } from '../components/UpgradeSheet'
import { OPEN_UPGRADE_EVENT } from '../lib/plusCopy'
import { ENTITLEMENT_CHANGED_EVENT, computeEntitlement, writeCachedEntitlement, type Entitlement } from '../lib/entitlement'

type EntitlementValue = Entitlement & {
  /** Opens the Leftly Plus upgrade sheet. */
  openUpgrade: () => void
}

const EntitlementContext = createContext<EntitlementValue | null>(null)

export function EntitlementProvider({ children, gatingEnabled }: { children: ReactNode; gatingEnabled?: boolean }) {
  // Computed synchronously from the build flag, the tester toggle and the cached purchase, so the first
  // paint already has the right answer (no locked flash).
  const [entitlement, setEntitlement] = useState<Entitlement>(() => computeEntitlement({ gatingEnabled }))

  useEffect(() => {
    writeCachedEntitlement(entitlement)
  }, [entitlement])

  // The tester toggle changes localStorage in Help; re-read when it signals a change.
  useEffect(() => {
    const refresh = () => setEntitlement((current) => {
      const next = computeEntitlement({ gatingEnabled })
      return next.isPlus === current.isPlus && next.source === current.source ? current : next
    })
    window.addEventListener(ENTITLEMENT_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(ENTITLEMENT_CHANGED_EVENT, refresh)
  }, [gatingEnabled])

  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const openUpgrade = useCallback(() => setUpgradeOpen(true), [])
  const closeUpgrade = useCallback(() => setUpgradeOpen(false), [])

  // The same door for tests and previews: dispatching this window event opens the sheet. Nothing sends it by itself.
  useEffect(() => {
    window.addEventListener(OPEN_UPGRADE_EVENT, openUpgrade)
    return () => window.removeEventListener(OPEN_UPGRADE_EVENT, openUpgrade)
  }, [openUpgrade])

  const value = useMemo<EntitlementValue>(() => ({ ...entitlement, openUpgrade }), [entitlement, openUpgrade])
  return (
    <EntitlementContext.Provider value={value}>
      {children}
      <UpgradeSheet isOpen={upgradeOpen} onClose={closeUpgrade} source={entitlement.source} />
    </EntitlementContext.Provider>
  )
}

const FALLBACK: EntitlementValue = { isPlus: true, source: 'web', openUpgrade: () => {} }

// eslint-disable-next-line react-refresh/only-export-components
export function useEntitlement(): EntitlementValue {
  return useContext(EntitlementContext) ?? FALLBACK
}
