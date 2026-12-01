import type { ReactNode } from 'react'

// Phone-only bottom navigation: four tabs with icons plus a raised Quick Add button in the middle.

export type MobileTabId = 'overview' | 'quick-add' | 'activity' | 'plans' | 'more'

type MobileTabBarProps = {
  activeTab: MobileTabId | null
  hasPayPeriod: boolean
  quickAddOverlayId: string
  moreOverlayId: string
  isQuickAddOpen: boolean
  isMoreOpen: boolean
  onOverview: () => void
  onQuickAdd: () => void
  onActivity: () => void
  onPlans: () => void
  onMore: () => void
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

const icons = {
  overview: (
    <Icon>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M10 20v-5h4v5" />
    </Icon>
  ),
  transactions: (
    <Icon>
      <path d="M7 4h10a1.5 1.5 0 0 1 1.5 1.5V20l-2.25-1.5L14 20l-2-1.5L10 20l-2.25-1.5L5.5 20V5.5A1.5 1.5 0 0 1 7 4Z" />
      <path d="M9 9h6M9 13h6" />
    </Icon>
  ),
  plans: (
    <Icon>
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="m7.5 14 3.5-4 3 2.5 4.5-5.5" />
    </Icon>
  ),
  more: (
    <Icon>
      <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
    </Icon>
  ),
  plus: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
}

function TabButton({
  label,
  icon,
  isActive,
  onClick,
  ariaLabel,
  dialogId,
  isDialogOpen,
}: {
  label: string
  icon: ReactNode
  isActive: boolean
  onClick: () => void
  ariaLabel: string
  dialogId?: string
  isDialogOpen?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-current={isActive && !dialogId ? 'page' : undefined}
      aria-pressed={isActive}
      aria-controls={dialogId}
      aria-expanded={dialogId ? isDialogOpen : undefined}
      aria-haspopup={dialogId ? 'dialog' : undefined}
      className={`leftly-tab ${isActive ? 'leftly-tab-active' : ''}`}
    >
      <span className="leftly-tab-icon">{icon}</span>
      <span className="leftly-tab-label">{label}</span>
    </button>
  )
}

export function MobileTabBar({
  activeTab,
  hasPayPeriod,
  quickAddOverlayId,
  moreOverlayId,
  isQuickAddOpen,
  isMoreOpen,
  onOverview,
  onQuickAdd,
  onActivity,
  onPlans,
  onMore,
}: MobileTabBarProps) {
  return (
    <nav aria-label="Main" className="leftly-tab-bar md:hidden">
      <div className="mx-auto grid max-w-xl grid-cols-5 items-end">
        <TabButton label="Overview" ariaLabel="Go to Overview" icon={icons.overview} isActive={activeTab === 'overview'} onClick={onOverview} />
        <TabButton label="Transactions" ariaLabel="Go to Transactions" icon={icons.transactions} isActive={activeTab === 'activity'} onClick={onActivity} />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onQuickAdd}
            aria-label={hasPayPeriod ? 'Add an expense' : 'Set up a paycheck to start adding expenses'}
            aria-controls={hasPayPeriod ? quickAddOverlayId : undefined}
            aria-expanded={hasPayPeriod ? isQuickAddOpen : undefined}
            aria-haspopup={hasPayPeriod ? 'dialog' : undefined}
            className={`leftly-tab-add ${activeTab === 'quick-add' ? 'leftly-tab-add-active' : ''}`}
          >
            {icons.plus}
          </button>
        </div>
        <TabButton label="Plans" ariaLabel="Go to Plans" icon={icons.plans} isActive={activeTab === 'plans'} onClick={onPlans} />
        <TabButton
          label="More"
          ariaLabel="Open More"
          icon={icons.more}
          isActive={activeTab === 'more'}
          onClick={onMore}
          dialogId={moreOverlayId}
          isDialogOpen={isMoreOpen}
        />
      </div>
    </nav>
  )
}
