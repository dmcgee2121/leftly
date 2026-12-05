/**
 * Every open slide-up panel registers here, newest last. The Android Back button closes the newest one
 * before doing anything else, so panels opened inside a screen (Accounts, Repeating items) close instead of the
 * whole screen jumping back to Overview.
 */
type Entry = { token: symbol; close: () => void }

const stack: Entry[] = []

export function registerOpenOverlay(close: () => void) {
  const token = Symbol('overlay')
  stack.push({ token, close })
  return () => {
    const index = stack.findIndex((entry) => entry.token === token)
    if (index !== -1) stack.splice(index, 1)
  }
}

/** Close the most recently opened panel. Returns false when no panel is open. */
export function closeTopOverlay() {
  const top = stack.at(-1)
  if (!top) return false
  top.close()
  return true
}

export function openOverlayCount() {
  return stack.length
}
