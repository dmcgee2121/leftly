import type { ReactNode } from 'react'
import { useEntitlement } from '../hooks/useEntitlement'
import { PlusBadge } from './PlusBadge'

/**
 * A compact locked card for look-ahead cards that sit among free ones: title, one-line benefit, Plus badge and a button that opens the upgrade sheet.
 * It never shows or computes anything for the locked feature.
 */
export function PlusLockedCard({ feature, title, description }: { feature: string; title: string; description: string }) {
  const { openUpgrade } = useEntitlement()
  return (
    <section className="leftly-glass grid min-w-0 gap-2 p-4" data-plus-feature={feature} data-plus-compact="true" aria-label={`${title} requires Leftly Plus`}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="min-w-0 break-words text-base font-semibold text-white">{title}</h3>
        <PlusBadge decorative />
      </div>
      <p className="min-w-0 break-words text-sm leading-6 text-slate-400">{description}</p>
      <button type="button" onClick={openUpgrade} className="button-secondary w-full sm:w-auto">See Leftly Plus</button>
    </section>
  )
}

/** Shows the children for people with Plus and a compact locked card for everyone else. Hides look-ahead only, never saved data. */
export function PlusCompactGate({ feature, title, description, children }: { feature: string; title: string; description: string; children: ReactNode }) {
  const { isPlus } = useEntitlement()
  if (isPlus) return <>{children}</>
  return <PlusLockedCard feature={feature} title={title} description={description} />
}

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
          <PlusBadge decorative />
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
