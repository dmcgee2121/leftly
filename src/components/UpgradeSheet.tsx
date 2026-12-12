import { AppOverlay } from './AppOverlay'
import { PlusBadge } from './PlusBadge'
import { PLUS_ADDS, PLUS_STAYS_FREE, PRICE_PLACEHOLDER, upgradeStatusLine } from '../lib/plusCopy'
import type { EntitlementSource } from '../lib/entitlement'

/**
 * The Leftly Plus upgrade sheet. It only ever opens because someone asked (openUpgrade), never by itself.
 * Buying and restoring are placeholders until Google Play billing is built.
 */
export function UpgradeSheet({
  isOpen,
  onClose,
  source,
  priceLabel = PRICE_PLACEHOLDER,
}: {
  isOpen: boolean
  onClose: () => void
  source: EntitlementSource
  /** Text from Google Play once billing exists. Never hard-code a price here. */
  priceLabel?: string
}) {
  const status = upgradeStatusLine(source)

  return (
    <AppOverlay
      id="leftly-upgrade-overlay"
      isOpen={isOpen}
      title="Leftly Plus"
      description="One payment, no subscription, no ads."
      desktopPresentation="dialog"
      closeLabel="Close"
      onClose={onClose}
    >
      <div className="grid gap-4">
        {status ? <p className="leftly-banner-success" role="status">{status}</p> : null}

        <section aria-labelledby="leftly-plus-free-heading" className="grid gap-2">
          <h3 id="leftly-plus-free-heading" className="text-sm font-semibold text-white">Always free</h3>
          <ul className="grid gap-1.5 text-sm text-slate-200">
            {PLUS_STAYS_FREE.map((item) => (
              <li key={item} className="break-words">{item}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="leftly-plus-adds-heading" className="grid gap-2">
          <h3 id="leftly-plus-adds-heading" className="text-sm font-semibold text-white">Plus adds</h3>
          <ul className="grid gap-1.5 text-sm text-slate-200">
            {PLUS_ADDS.map((item) => (
              <li key={item.label} className="flex flex-wrap items-center gap-2 break-words">
                <span>{item.label}</span>
                {item.comingLater ? <span className="text-xs font-medium text-amber-200">(coming later)</span> : null}
              </li>
            ))}
          </ul>
        </section>

        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-100">
          <PlusBadge decorative />
          <span>{priceLabel}</span>
        </p>
        <p className="text-sm text-slate-300">Buying and restoring open in a later update. Nothing is charged today.</p>

        <div className="leftly-sheet-footer leftly-sheet-footer-sticky">
          <div className="leftly-action-grid">
            <button type="button" disabled className="button-primary w-full sm:w-auto">Buy Leftly Plus (coming soon)</button>
            <button type="button" disabled className="button-secondary w-full sm:w-auto">Restore purchase (coming soon)</button>
            <button type="button" onClick={onClose} className="button-secondary w-full sm:w-auto">Not now</button>
          </div>
        </div>
      </div>
    </AppOverlay>
  )
}
