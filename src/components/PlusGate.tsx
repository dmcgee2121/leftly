import type { ReactNode } from 'react'
import { useEntitlement } from '../hooks/useEntitlement'
import { PlusBadge } from './PlusBadge'

/**
 * Shows its children for people with Leftly Plus, and a calm locked card for everyone else.
 * Gating hides creation and look-ahead only: pass readOnlyContent to keep existing data visible.
 */
export function PlusGate({
  feature,
  title,
  description,
  readOnlyContent,
  onBack,
  backLabel = 'Back',
  forceLocked = false,
  children,
}: {
  /** Short id for the feature (used in tests and later analytics-free labelling). */
  feature: string
  title: string
  description: string
  /** Existing data a lapsed person can still see (and export). */
  readOnlyContent?: ReactNode
  onBack?: () => void
  backLabel?: string
  /** For tests and previews only: show the locked card even when the person has Plus. */
  forceLocked?: boolean
  children: ReactNode
}) {
  const { isPlus, openUpgrade } = useEntitlement()
  if (isPlus && !forceLocked) return <>{children}</>

  return (
    <div className="grid gap-4" data-plus-feature={feature}>
      <div className="leftly-shell grid gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <PlusBadge />
        </div>
        <p className="text-sm text-slate-200">{description}</p>
        <p className="text-sm text-slate-300">Your data is never locked. Everything you already saved stays here and can be exported.</p>
        <div className="leftly-action-grid">
          <button type="button" onClick={openUpgrade} className="button-primary w-full sm:w-auto">See Leftly Plus</button>
          {onBack ? <button type="button" onClick={onBack} className="button-secondary w-full sm:w-auto">{backLabel}</button> : null}
        </div>
      </div>
      {readOnlyContent ?? null}
    </div>
  )
}
