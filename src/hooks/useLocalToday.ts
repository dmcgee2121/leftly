import { useEffect, useState } from 'react'
import { localToday } from '../lib/accounts'

/** Milliseconds from now until the next local midnight (plus a second of slack). */
export function msUntilNextLocalDay(now: Date = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
  return Math.max(1000, next.getTime() - now.getTime())
}

/**
 * Today's local date (YYYY-MM-DD) that stays current: it rolls over at midnight and is re-read when the
 * app comes back to the foreground, since timers don't run while a phone app is in the background.
 */
export function useLocalToday() {
  const [today, setToday] = useState(() => localToday())

  useEffect(() => {
    let timer = 0
    const refresh = () => {
      setToday(localToday())
      window.clearTimeout(timer)
      timer = window.setTimeout(refresh, msUntilNextLocalDay())
    }
    timer = window.setTimeout(refresh, msUntilNextLocalDay())
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  return today
}
