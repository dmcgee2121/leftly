// Tracks whether the last attempt to save to this device failed, so the app can tell the person
// instead of failing silently. A later successful save clears it. Pure and tiny on purpose.

type Listener = () => void

// Failures are tracked per storage key: a later good save of a different key must not hide
// a problem with data that still has not been saved.
const failedKeys = new Set<string>()
const listeners = new Set<Listener>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function reportSaveResult(key: string, ok: boolean) {
  const wasFailed = failedKeys.size > 0
  if (ok) failedKeys.delete(key)
  else failedKeys.add(key)
  if (wasFailed !== failedKeys.size > 0) emit()
}

export function isKeyFailed(key: string) {
  return failedKeys.has(key)
}

export function getSaveFailed() {
  return failedKeys.size > 0
}

export function subscribeSaveStatus(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function resetSaveStatusForTests() {
  failedKeys.clear()
  listeners.clear()
}
