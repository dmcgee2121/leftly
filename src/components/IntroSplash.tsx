// Animated intro (LFT-037): the leaf mark draws in, the letters outline then fill, a mint dot lands,
// then "Know what's left." fades in and the whole screen fades into the app.
// Tap or press a key to skip. People who prefer reduced motion get a short, still version.
import { useEffect, useState, type CSSProperties } from 'react'
import {
  INTRO_TAGLINE,
  INTRO_TIMING,
  INTRO_WORDMARK,
  getIntroSchedule,
  hasIntroPlayed,
  letterDelayMs,
  markIntroPlayed,
} from '../lib/intro'

type Phase = 'showing' | 'leaving' | 'gone'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function LeafMark() {
  return (
    <svg viewBox="0 0 48 48" className="leftly-intro-leaf" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="leftly-intro-leaf-fill" x1="8" y1="40" x2="40" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#17b982" />
          <stop offset="1" stopColor="#62e9b8" />
        </linearGradient>
      </defs>
      <path
        className="leftly-intro-leaf-fill"
        d="M8 34C8 18 20 8 40 8C40 28 30 40 14 40C11 40 9 38 8 34Z"
        fill="url(#leftly-intro-leaf-fill)"
      />
      <path
        className="leftly-intro-leaf-outline"
        pathLength={1}
        d="M8 34C8 18 20 8 40 8C40 28 30 40 14 40C11 40 9 38 8 34Z"
        stroke="#9af4d0"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        className="leftly-intro-leaf-vein"
        pathLength={1}
        d="M10.5 37.5C18 28 25 20.5 33 14"
        stroke="#06201f"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function IntroSplash() {
  const [phase, setPhase] = useState<Phase>(() => (hasIntroPlayed() ? 'gone' : 'showing'))
  const reduced = prefersReducedMotion()

  useEffect(() => {
    if (phase !== 'showing') return undefined
    const { leaveAtMs, doneAtMs } = getIntroSchedule(reduced)
    const leaveTimer = window.setTimeout(() => setPhase('leaving'), leaveAtMs)
    const doneTimer = window.setTimeout(() => {
      markIntroPlayed()
      setPhase('gone')
    }, doneAtMs)
    return () => {
      window.clearTimeout(leaveTimer)
      window.clearTimeout(doneTimer)
    }
  }, [phase, reduced])

  // Skipping: fade out quickly, then finish.
  useEffect(() => {
    if (phase !== 'leaving') return undefined
    const doneTimer = window.setTimeout(() => {
      markIntroPlayed()
      setPhase('gone')
    }, INTRO_TIMING.skipFadeMs)
    return () => window.clearTimeout(doneTimer)
  }, [phase])

  useEffect(() => {
    if (phase === 'gone') return undefined
    const skip = () => setPhase((current) => (current === 'showing' ? 'leaving' : current))
    window.addEventListener('keydown', skip)
    return () => window.removeEventListener('keydown', skip)
  }, [phase])

  if (phase === 'gone') return null

  return (
    <div
      className={`leftly-intro ${phase === 'leaving' ? 'leftly-intro-leaving' : ''}`}
      aria-hidden="true"
      onPointerDown={() => setPhase((current) => (current === 'showing' ? 'leaving' : current))}
    >
      <div className="leftly-intro-glow" />
      <div className="leftly-intro-brand">
        <LeafMark />
        <p className="leftly-intro-wordmark">
          {INTRO_WORDMARK.split('').map((letter, index) => (
            <span key={`${letter}-${index}`} className="leftly-intro-letter" style={{ '--letter-delay': `${letterDelayMs(index)}ms` } as CSSProperties}>
              {letter}
            </span>
          ))}
          <span className="leftly-intro-dot" />
        </p>
      </div>
      <p className="leftly-intro-tagline">{INTRO_TAGLINE}</p>
    </div>
  )
}
