// Shared building blocks: section shells, form fields, badges and messages.
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'

export function SectionShell({
  title,
  description,
  compact = false,
  bare = false,
  allowStickyFooter = false,
  children,
}: {
  title: string
  description: string
  compact?: boolean
  bare?: boolean
  /** Clip only sideways (not hidden), so a pinned footer inside can follow the person down the page. */
  allowStickyFooter?: boolean
  children: ReactNode
}) {
  if (bare) {
    return <div>{children}</div>
  }

  if (compact) {
    return <div className="leftly-shell overflow-hidden p-3 sm:p-4">{children}</div>
  }

  return (
    <div className={`leftly-shell ${allowStickyFooter ? 'overflow-x-clip' : 'overflow-hidden'}`}>
      <div className="border-b border-slate-800/70 px-4 py-4 sm:px-5 sm:py-5">
        <h2 className="leftly-section-title">{title}</h2>
        <p className="leftly-section-helper">{description}</p>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  )
}

export function MoreBackBar({ onBack, label = 'Back to More' }: { onBack: () => void; label?: string }) {
  return (
    <div className="mb-4 flex">
      <button type="button" onClick={onBack} className="button-secondary w-full sm:w-auto">
        {label}
      </button>
    </div>
  )
}

export function TabButton({
  label,
  active,
  disabled = false,
  onClick,
}: {
  label: string
  active: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`min-h-11 shrink-0 rounded-full border px-4 py-2.5 text-sm font-semibold tracking-[0.01em] transition disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100 shadow-[0_0_0_1px_rgba(34,211,238,0.15)]'
          : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
      }`}
    >
      {label}
    </button>
  )
}

/**
 * A label wrapped around one control. Optional: required marks the control aria-required; error is the id of the message
 * that explains a problem with it (linked with aria-describedby, and the control is marked invalid while that id is set).
 */
export function Field({ label, children, required = false, error }: { label: string; children: ReactNode; required?: boolean; error?: string }) {
  const child = Children.count(children) === 1 ? Children.toArray(children)[0] : null
  const extra: Record<string, unknown> = {}
  if (required) extra['aria-required'] = true
  if (error) {
    extra['aria-describedby'] = error
    extra['aria-invalid'] = true
  }
  const control = isValidElement(child) && Object.keys(extra).length > 0 ? cloneElement(child as ReactElement<Record<string, unknown>>, extra) : children
  return (
    <label className="leftly-field">
      <span>{label}</span>
      <span className="leftly-input-shell">
        {control}
      </span>
    </label>
  )
}

export function FormMessage({ children, id }: { children: string; id?: string }) {
  return (
    <p id={id} className="leftly-banner-warning" role="alert">
      {children}
    </p>
  )
}

export function SuccessMessage({ children }: { children: string }) {
  return (
    <p className="leftly-banner-success" role="status">
      {children}
    </p>
  )
}

export function EmptyState({
  title,
  text,
  compact = false,
}: {
  title: string
  text: string
  compact?: boolean
}) {
  return (
    <div className={`leftly-empty ${compact ? 'leftly-empty-compact' : ''}`}>
      <p className="text-sm font-medium text-white">{title}</p>
      <p className={`mt-1 text-sm leading-6 text-slate-400 ${compact ? 'max-w-md' : ''}`}>{text}</p>
    </div>
  )
}

/** Short status words ("Signed out", "Optional") stay on one line; longer or user-written text wraps at spaces. */
const isShortLabel = (children: ReactNode) => typeof children === 'string' && children.length <= 16

export function Badge({
  children,
  muted = false,
  success = false,
}: {
  children: ReactNode
  muted?: boolean
  success?: boolean
}) {
  const className = success ? 'leftly-chip-success' : muted ? 'leftly-chip-muted' : 'leftly-chip-default'

  return <span className={`leftly-chip px-3 py-1 text-xs font-medium ${className} ${isShortLabel(children) ? 'leftly-chip-count' : ''}`}>{children}</span>
}

export function MiniStat({
  label,
  value,
  detail,
  tone = 'default',
  dense = false,
}: {
  label: string
  value: string
  detail?: string
  tone?: 'default' | 'highlight'
  dense?: boolean
}) {
  return (
    <div
      className={`leftly-shell-soft px-3 ${dense ? 'py-2.5' : 'py-3 sm:py-3.5'} ${tone === 'highlight' ? 'leftly-shell-accent' : ''}`}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:text-xs">{label}</p>
      <p className={`mt-2 ${dense ? 'text-sm sm:text-[0.96rem]' : 'text-base sm:text-lg'} font-semibold tracking-[-0.02em] leading-tight ${tone === 'highlight' ? 'text-cyan-50' : 'text-white'}`}>{value}</p>
      {detail ? <p className={`mt-1 text-[11px] leading-5 text-slate-400 ${dense ? 'sm:text-[11px]' : 'sm:text-xs'}`}>{detail}</p> : null}
    </div>
  )
}

export function MiniTargetStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-1 truncate text-xs font-semibold text-white">{value}</p>
    </div>
  )
}

// ---- LFT-033 design system components ----

/** Big gradient card used for the headline number on a screen (e.g. Money left over). */
export function HeroCard({
  label,
  value,
  caption,
  aside,
  children,
}: {
  label: string
  value: string
  caption?: string
  aside?: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="leftly-hero" aria-label={label}>
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="leftly-hero-label">{label}</p>
          <p className="leftly-hero-value break-words">{value}</p>
          {caption ? <p className="mt-1.5 text-sm text-cyan-100">{caption}</p> : null}
        </div>
        {aside ? <div className="relative z-10 shrink-0 text-right text-sm text-cyan-50">{aside}</div> : null}
      </div>
      {children ? <div className="relative z-10 mt-3">{children}</div> : null}
    </section>
  )
}

/** Rounded square that holds an icon, used at the start of list rows. */
export function IconTile({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <span className={`leftly-icon-tile ${warn ? 'leftly-icon-tile-warn' : ''}`} aria-hidden="true">
      {children}
    </span>
  )
}

/** Marks a feature that is planned but not built yet, instead of hiding or faking it. */
export function ComingSoon({ children = 'Coming soon' }: { children?: ReactNode }) {
  return <span className="leftly-coming-soon">{children}</span>
}
