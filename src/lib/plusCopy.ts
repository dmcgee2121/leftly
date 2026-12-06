import type { EntitlementSource } from './entitlement'

/** Window event that opens the Leftly Plus upgrade sheet. Only openUpgrade() (and tests) send it; nothing opens it on its own. */
export const OPEN_UPGRADE_EVENT = 'leftly:open-upgrade'

/** Shown until Google Play billing exists. The real price always comes from Google Play, never from this app's code. */
export const PRICE_PLACEHOLDER = 'Price shown by Google Play'

/** What stays free, always. Keep in step with docs/leftly-plus-gating.md. */
export const PLUS_STAYS_FREE = [
  'Paycheck math (Money In, Money Out, Money Left Over)',
  'Money Out',
  'Repeating items',
  'History',
  'Backups and exports',
  'Your data is never locked',
] as const

export type PlusFeature = { label: string; comingLater?: boolean }

/** What Plus adds. */
export const PLUS_ADDS: readonly PlusFeature[] = [
  { label: 'Forecast and paycheck planner' },
  { label: '4-week cash flow' },
  { label: 'Planning horizon' },
  { label: 'Trends & habits' },
  { label: 'Debt payoff' },
  { label: 'Bank CSV import' },
  { label: 'Custom categories and targets' },
  { label: 'History search and insights' },
  { label: 'Calendar' },
  { label: 'Bill reminders', comingLater: true },
]

/** The status line at the top of the sheet, or null when there is nothing special to say. */
export function upgradeStatusLine(source: EntitlementSource): string | null {
  if (source === 'tester') return 'Plus unlocked for testers'
  if (source === 'purchase') return 'Leftly Plus is unlocked on this device'
  return null
}
