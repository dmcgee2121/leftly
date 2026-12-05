// Tracks whether the last attempt to save to this device failed, so the app can tell the person
// instead of failing silently. A later successful save clears it. Pure and tiny on purpose.

type Listener = () => void

let failed = false
const listeners = new Set<Listener>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function reportSaveResult(ok: boolean) {
  if (failed === !ok) return
  failed = !ok
  emit()
}

export function getSaveFailed() {
  return failed
}

export function subscribeSaveStatus(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function resetSaveStatusForTests() {
  failed = false
  listeners.clear()
}
