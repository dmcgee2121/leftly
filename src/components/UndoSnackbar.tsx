import { useEffect } from 'react'
import { UNDO_TIMEOUT_MS } from '../lib/undo'

export type UndoAction = {
  key: number
  message: string
  undo: () => void
  /** The pay period the deletion happened in; Undo is hidden once a different period is active. */
  scope: string
}

/** A short-lived bar above the tab bar: "Deleted bill Phone. [Undo]". Disappears on its own after a few seconds. */
export function UndoSnackbar({ action, onDismiss }: { action: UndoAction | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!action) return
    const timer = window.setTimeout(onDismiss, UNDO_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
    // Restart the timer only for a new deletion, not on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action?.key])

  return (
    <div className="leftly-snackbar-region" role="status" aria-live="polite">
      {action ? (
        <div key={action.key} className="leftly-snackbar">
          <p className="min-w-0 flex-1 truncate text-sm text-slate-100">{action.message}</p>
          <button
            type="button"
            onClick={() => {
              action.undo()
              onDismiss()
            }}
            className="leftly-snackbar-action"
          >
            Undo
          </button>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="leftly-snackbar-dismiss">
            ×
          </button>
        </div>
      ) : null}
    </div>
  )
}
