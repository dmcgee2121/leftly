// Timing and once-per-launch state for the animated intro screen (LFT-037).

export const INTRO_WORDMARK = 'Leftly'
export const INTRO_TAGLINE = "Know what's left."

/** Milliseconds from the start of the intro. Kept in one place so the CSS and the timers agree. */
export const INTRO_TIMING = {
  letterStartMs: 400,
  letterStepMs: 80,
  leaveAtMs: 2250,
  doneAtMs: 2650,
  reducedLeaveAtMs: 900,
  reducedDoneAtMs: 1200,
  skipFadeMs: 250,
} as const

export function letterDelayMs(index: number) {
  return INTRO_TIMING.letterStartMs + index * INTRO_TIMING.letterStepMs
}

export function getIntroSchedule(reducedMotion: boolean) {
  return reducedMotion
    ? { leaveAtMs: INTRO_TIMING.reducedLeaveAtMs, doneAtMs: INTRO_TIMING.reducedDoneAtMs }
    : { leaveAtMs: INTRO_TIMING.leaveAtMs, doneAtMs: INTRO_TIMING.doneAtMs }
}

// The intro plays once each time the app is opened, not on every screen change.
let hasPlayed = false

export function hasIntroPlayed() {
  return hasPlayed
}

export function markIntroPlayed() {
  hasPlayed = true
}

export function resetIntroForTests() {
  hasPlayed = false
}
