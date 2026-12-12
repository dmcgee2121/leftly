import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AppOverlay } from './AppOverlay'
import type { Bill } from '../types/budget'

/**
 * Asked when a bill whose amount changes (power, water) is marked paid: what was the real amount?
 * The estimate is filled in, so a bill that came in exactly as estimated is one tap (LFT-057).
 */
export function RealAmountOverlay({
  bill,
  formatCurrency,
  onCancel,
  onConfirm,
}: {
  bill: Bill | null
  formatCurrency: (value: number) => string
  onCancel: () => void
  onConfirm: (amount: number) => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [shownFor, setShownFor] = useState<string | null>(null)

  // Start from the estimate every time it opens, including reopening the same bill after Cancel.
  if (!bill && shownFor !== null) {
    setShownFor(null)
  }
  if (bill && shownFor !== bill.id) {
    setShownFor(bill.id)
    setValue(bill.amount.toFixed(2))
    setError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(value)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter the amount you paid, greater than $0.')
      return
    }
    onConfirm(Math.round(amount * 100) / 100)
  }

  return (
    <AppOverlay
      id="leftly-real-amount-overlay"
      isOpen={Boolean(bill)}
      title={bill ? `What was ${bill.name}?` : 'Real amount'}
      description={bill ? `Leftly estimated ${formatCurrency(bill.amount)}. Enter what the bill really came to; future estimates learn from it.` : ''}
      desktopPresentation="dialog"
      closeLabel="Cancel"
      initialFocusRef={inputRef}
      onClose={onCancel}
    >
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <label className="leftly-field">
          <span>Amount paid</span>
          <span className="leftly-input-shell">
            <input autoComplete="off" enterKeyHint="done"
              ref={inputRef}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </span>
        </label>
        {error ? (
          <p className="leftly-banner-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="leftly-action-grid sm:flex sm:justify-end">
          <button type="button" onClick={onCancel} className="button-secondary w-full sm:w-auto">
            Cancel
          </button>
          <button type="submit" className="button-primary w-full sm:w-auto">
            Mark paid
          </button>
        </div>
      </form>
    </AppOverlay>
  )
}
