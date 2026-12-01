// Small line icon set used in list rows and action tiles (LFT-034). Generic shapes only, no brand logos.
import type { ReactNode } from 'react'

function svg(children: ReactNode, size = 22) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const icons = {
  home: (
    svg(
      <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M10 20v-5h4v5" />
      </>,
    )
  ),
  bolt: (
    svg(
      <>
      <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12.5z" />
      </>,
    )
  ),
  play: (
    svg(
      <>
      <rect x="3.5" y="5" width="17" height="14" rx="3" />
      <path d="m10 9.5 5 2.5-5 2.5z" />
      </>,
    )
  ),
  car: (
    svg(
      <>
      <path d="M5 16V11l1.7-4.2A2 2 0 0 1 8.6 5.5h6.8a2 2 0 0 1 1.9 1.3L19 11v5" />
      <path d="M3.5 16h17v2.5h-17zM5 11h14" />
      <circle cx="7.5" cy="14" r=".6" fill="currentColor" />
      <circle cx="16.5" cy="14" r=".6" fill="currentColor" />
      </>,
    )
  ),
  food: (
    svg(
      <>
      <path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" />
      <path d="M17 21V3c-2.5 1.5-3.5 5-3.5 8H17" />
      </>,
    )
  ),
  card: (
    svg(
      <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M7 15h3" />
      </>,
    )
  ),
  shield: (
    svg(
      <>
      <path d="M12 3 5 6v5.5c0 4.2 2.8 7.6 7 9.5 4.2-1.9 7-5.3 7-9.5V6z" />
      <path d="m9 12 2 2 4-4" />
      </>,
    )
  ),
  person: (
    svg(
      <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
      </>,
    )
  ),
  tag: (
    svg(
      <>
      <path d="M3.5 12.5V4.5h8l9 9-8 8z" />
      <circle cx="8" cy="9" r="1.2" fill="currentColor" />
      </>,
    )
  ),
  bag: (
    svg(
      <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
      </>,
    )
  ),
  bank: (
    svg(
      <>
        <path d="M3 9.5 12 4l9 5.5" />
        <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3.5 20h17" />
      </>,
    )
  ),
  piggy: (
    svg(
      <>
        <path d="M5 11.5c0-3 3-5 7-5 1.6 0 3 .3 4.2.9L19 6v3.2c.6.7 1 1.5 1 2.3 0 1-.5 1.9-1.4 2.6V17h-3v-1.3c-.8.2-1.7.3-2.6.3h-1.8c-.9 0-1.8-.1-2.6-.3V17h-3v-2.9C5.6 13.4 5 12.5 5 11.5z" />
        <circle cx="15.5" cy="10.5" r=".7" fill="currentColor" />
      </>,
    )
  ),
  cash: (
    svg(
      <>
        <rect x="3" y="6.5" width="18" height="11" rx="2.5" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6.5 9.5v.01M17.5 14.5v.01" />
      </>,
    )
  ),
  link: (
    svg(
      <>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />
      </>,
    )
  ),
  plusCircle: (
    svg(
      <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
      </>,
    )
  ),
  receipt: (
    svg(
      <>
      <path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
      </>,
    )
  ),
  calendar: (
    svg(
      <>
      <rect x="4" y="5" width="16" height="15" rx="2.5" />
      <path d="M4 10h16M9 3v4M15 3v4" />
      </>,
    )
  ),
  chart: (
    svg(
      <>
      <path d="M5 20V13M12 20V6M19 20v-9" />
      </>,
    )
  ),
}
