import { useSyncExternalStore } from 'react'
import { getSaveFailed, subscribeSaveStatus } from '../lib/saveStatus'

/** Shown only while the last save to this device failed. Goes away by itself once a save works again. */
export function SaveFailureBanner({ onOpenBackup }: { onOpenBackup: () => void }) {
  const failed = useSyncExternalStore(subscribeSaveStatus, getSaveFailed, getSaveFailed)
  if (!failed) return null
  return (
    <div role="alert" className="leftly-shell-soft mt-2 grid gap-2 border-rose-400/30 bg-rose-400/10 p-3">
      <p className="text-sm leading-6 text-slate-100">Leftly couldn&apos;t save your last change. Export a backup now.</p>
      <button type="button" onClick={onOpenBackup} className="button-primary w-full sm:w-auto">
        Go to Data &amp; backup
      </button>
    </div>
  )
}
