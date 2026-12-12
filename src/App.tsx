import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  clearAllAppData,
  addPayPeriodSnapshot,
  deletePayPeriodSnapshot,
  buildLeftlyBackup,
  clearSetupDraft,
  getLeftlyBackupSummary,
  parseLeftlyBackupJson,
  loadActiveBudgetPeriod,
  loadActiveTab,
  loadBills,
  loadCategoryOrder,
  loadCategoryOrderMode,
  loadCategoryTargets,
  loadCustomCategories,
  loadExpenses,
  loadAccounts,
  loadMerchantRules,
  loadSubscriptions,
  loadGoals,
  loadDebts,
  loadPreferences,
  loadDataSafetyMeta,
  loadPayPeriodHistory,
  loadRawSetupDraft,
  loadSortMode,
  loadRecurringTemplates,
  savePreferences,
  saveActiveBudgetPeriod,
  saveActiveTab,
  saveBills,
  saveCategoryOrder,
  saveCategoryOrderMode,
  saveCategoryTargets,
  saveCustomCategories,
  saveExpenses,
  saveAccounts,
  saveMerchantRules,
  saveSubscriptions,
  saveGoals,
  saveDebts,
  savePayPeriodHistory,
  restoreLeftlyBackup,
  recordJsonExportInitiated,
  recordRestore,
  saveRecurringTemplates,
  saveSetupDraft,
  saveSortMode,
  serializeLeftlyBackup,
  DEFAULT_PREFERENCES,
} from './lib/storage'
import { buildRestorePreview, formatRecoveryTimestamp } from './lib/backupRecovery'
import {
  FALLBACK_CATEGORY,
  getAllCategories,
  getCategoryReferenceCounts,
  isBuiltInCategory,
  removeCategoryTargetKey,
  reconcileCategoryOrder,
  removeCategoryFromCustomList,
  replaceCategoryAcrossData,
  removeTargetKeyAcrossHistorySnapshots,
  renameCategoryTargetKey,
  updateTargetKeysAcrossHistorySnapshots,
  validateCategoryName,
} from './lib/categories'
import {
  MAIN_BILL_PLAN,
  formatRecurringScheduleLabel,
  generateRecurringItems,
  getRecurringPeriodKey,
  normalizeRecurringPlanName,
  syncTemplateIntoPeriod,
} from './lib/recurring'
import { createAllHistoryCsv, createCurrentPeriodCsv, createHistorySnapshotCsv, downloadCsv } from './lib/export'
import { downloadTextFile, isNativePlatform } from './lib/native'
import { App as CapacitorApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import {
  DEFAULT_CATEGORIES,
  type Account,
  type Bill,
  type BudgetCategory,
  type BudgetPeriod,
  type CategoryOrderMode,
  type CategoryTargets,
  type Expense,
  type LeftlyPreferences,
  type PayPeriodSnapshot,
  type PayCadence,
  type RecurringItemTemplate,
  type SortMode,
} from './types/budget'
import type { EditTarget } from './components/EditItemPanel'
import { EditItemPanel } from './components/EditItemPanel'
import { DataSection } from './components/DataSection'
import { LandingScreen } from './components/LandingScreen'
import { ApplyBillPlanPanel } from './components/ApplyBillPlanPanel'
import { RecurringSection } from './components/RecurringSection'
import { SetupFlowPanel } from './components/SetupFlowPanel'
import { StartFromHistoryPanel } from './components/StartFromHistoryPanel'
import { PayPeriodCalendar } from './components/PayPeriodCalendar'
import { StartNewPayPeriodPanel } from './components/StartNewPayPeriodPanel'
import { HelpAboutFeedbackSection } from './components/HelpAboutFeedbackSection'
import { PlanningHorizonDetail, PlanningHorizonSummary } from './components/PlanningHorizonPanel'
import { AppOverlay } from './components/AppOverlay'
import { ConfirmActionOverlay, type ConfirmActionDetail } from './components/ConfirmActionOverlay'
import { PwaLifecycle } from './components/PwaLifecycle'
import { MobileTabBar } from './components/MobileTabBar'
import { ItemRow, PaidToggle } from './components/ItemRow'
import { UndoSnackbar, type UndoAction } from './components/UndoSnackbar'
import { reinsertAt } from './lib/undo'
import { closeTopOverlay } from './lib/overlayStack'
import { localToday } from './lib/accounts'
import { useLocalToday } from './hooks/useLocalToday'
import { SaveFailureBanner } from './components/SaveFailureBanner'
import { AccountsSection } from './components/AccountsSection'
import { MoneyOutSection } from './components/MoneyOutSection'
import { buildMoneyOutLines, type MoneyOutFilter } from './lib/moneyOut'
import { buildNextPeriodItems, suggestNextPeriodDates } from './lib/nextPaycheck'
import { loadLastExpenseAccountId, saveLastExpenseAccountId } from './lib/storage'
import { getDurableStartupResult } from './lib/durableStore'
import { describeLastBackup, loadBackupReminderSnooze, shouldShowBackupReminder, snoozeBackupReminder } from './lib/backupReminder'
import { BackupReminderCard } from './components/BackupReminderCard'
import { usePwaLifecycle } from './components/usePwaLifecycle'
import { getLeftlyCloudConfig, getStorageChipLabel } from './lib/cloudConfig'
import { buildForecast, parseForecastIncome } from './lib/forecast'
import { PlansSection } from './components/PlansSection'
import { ImportCsvSection } from './components/ImportCsvSection'
import { SubscriptionsSection } from './components/SubscriptionsSection'
import { GoalsSection } from './components/GoalsSection'
import { DebtSection } from './components/DebtSection'
import { PlusCompactGate, PlusGate } from './components/PlusGate'
import { PlusBadge } from './components/PlusBadge'
import { DebtReadOnlyList, ImportUndoOnly } from './components/PlusLockedViews'
import { useEntitlement } from './hooks/useEntitlement'
import { UpcomingList, UpcomingSection } from './components/UpcomingSection'
import { TrendsSection } from './components/TrendsSection'
import { CashFlowSection } from './components/CashFlowSection'
import { buildCashFlow, estimateDailySpending, spendableBalance, spendableBalanceAge } from './lib/cashflow'
import { buildTrends } from './lib/trends'
import { buildUpcoming, UPCOMING_CARD_DAYS, UPCOMING_SCREEN_DAYS } from './lib/upcoming'
import { summarizeDebts, type Debt } from './lib/debt'
import { summarizeGoals, type SavingsGoal } from './lib/goals'
import { detectSubscriptionCandidates, subscriptionChargesInPeriod, type Subscription, type SubscriptionCharge } from './lib/subscriptions'
import { renameRuleCategory, type MerchantRule } from './lib/csvImport'
import { buildSmartInsights, isPlusInsight, type InsightAction } from './lib/smartInsights'
import { buildPlanningHorizon, getPlanningPlanNames, type PlanningHorizonLength, type PlanningPlanFilter } from './lib/planningHorizon'
import { buildPayPeriodInsights, type InsightRange } from './lib/insights'
import { buildQuickAddSuggestions, type QuickAddSuggestion } from './lib/quickAddSuggestions'
import { calculatePayPeriodTotals } from './lib/budgetMath'
import { learnBillAmount, needsRealAmount } from './lib/variableBills'
import { RealAmountOverlay } from './components/RealAmountOverlay'
import { allocateSetAsideCoverage, closeSetAsideReserves, readSetAsideReserves, type SetAsideReserves } from './lib/setAside'
import { createManualBill, createManualExpense } from './lib/manualEntries'
import { buildRecentActivity } from './lib/recentActivity'
import { formatDateLabel, formatDateRangeLabel } from './lib/dateLabels'
import { CategoryCard } from './components/CategoryCards'
import { HistoryInsightsSummaryCard, HistorySection, PayPeriodInsightsPanel } from './components/HistorySection'
import { CategoryIcon } from './components/icons'
import { icons } from './components/iconSet'
import { PaycheckSheet } from './components/PaycheckSheet'
import { SpendingBreakdownCard, type BreakdownSlice } from './components/OverviewCards'
import { FinancialPulseHero, OverviewSectionHeader, OverviewActionCard, OverviewListRow, DueSoonStatusBadge, BillPaymentProgress, PaycheckAllocation, BillPaymentSummaryBlock, ForecastDetail } from './components/OverviewCards'
import { Field, FormMessage, EmptyState, TabButton, SectionShell, SuccessMessage, Badge, MoreBackBar } from './components/ui'
import { formatHistoryPeriodLabel, calculateCategoryTargetProgress } from './lib/appHelpers'
import type { BillPaymentSummary, CategorySummary, BudgetItem, DueSoonBillRow } from './types/app'

type MainTabKey = 'overview' | 'quick-add' | 'activity' | 'plans' | 'more'
type MoreMenuKey = 'income' | 'cashflow' | 'recurring' | 'history' | 'accounts' | 'categories' | 'goals' | 'debt' | 'upcoming' | 'trends' | 'import' | 'subscriptions' | 'data' | 'help'
type TabKey = MainTabKey | MoreMenuKey
type OverlayKey = Extract<TabKey, 'quick-add' | 'more'>
type ContentTabKey = Exclude<TabKey, OverlayKey>
type ActiveOverlay = OverlayKey | 'quick-bill' | 'history-detail' | 'forecast' | 'insights' | 'planning-horizon' | 'confirm-action' | null
type PayPeriodDraft = {
  cadence: PayCadence
  income: string
  startDate: string
  endDate: string
}

type BillDraft = {
  name: string
  amount: string
  dueDate: string
  category: BudgetCategory
}

type ExpenseDraft = {
  name: string
  amount: string
  date: string
  category: BudgetCategory
}
type PendingConfirmation = {
  kind:
    | 'bill'
    | 'expense'
    | 'history'
    | 'recurring'
    | 'import'
    | 'demo'
    | 'reset'
    | 'category'
    | 'empty-archive'
    | 'setup-draft'
  title: string
  description: string
  details: ConfirmActionDetail[]
  confirmLabel: string
  execute: () => void
}

type CurrentPeriodItemFilter = 'all' | 'bills' | 'expenses' | 'set-asides' | 'unpaid-bills' | 'paid-bills'

// The date as it is on the wall where the person is. toISOString() gives the UTC date, which is already
// tomorrow in the evening in the US and would put new expenses on the wrong day.
function formatIsoDate(date: Date) {
  return localToday(date)
}

const dueSoonDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})

function addDays(value: Date, days: number) {
  const next = new Date(value)
  next.setDate(next.getDate() + days)
  return next
}

function parseLocalDate(value: string) {
  return new Date(`${value}T00:00:00`)
}

function cloneBillForDemo(bill: Bill): Bill {
  return {
    ...bill,
    id: crypto.randomUUID(),
  }
}

function cloneExpenseForDemo(expense: Expense): Expense {
  return {
    ...expense,
    id: crypto.randomUUID(),
  }
}

function summarizeBillPayments(bills: Bill[]): BillPaymentSummary {
  return bills.reduce<BillPaymentSummary>(
    (summary, bill) => {
      summary.totalCount += 1
      summary.totalAmount += bill.amount

      if (bill.isPaid) {
        summary.paidCount += 1
        summary.paidAmount += bill.amount
      } else {
        summary.unpaidCount += 1
        summary.unpaidAmount += bill.amount
      }

      return summary
    },
    {
      totalCount: 0,
      paidCount: 0,
      unpaidCount: 0,
      totalAmount: 0,
      paidAmount: 0,
      unpaidAmount: 0,
    },
  )
}

function buildDemoHistorySnapshot(params: {
  label: string
  period: BudgetPeriod
  bills: Bill[]
  expenses: Expense[]
  categoryTargets?: CategoryTargets
}): PayPeriodSnapshot {
  const archivedAt = new Date().toISOString()
  const totals = calculatePayPeriodTotals(params.period, params.bills, params.expenses)

  return {
    id: crypto.randomUUID(),
    label: params.label,
    cadence: params.period.cadence,
    startDate: params.period.startDate,
    endDate: params.period.endDate,
    income: params.period.income,
    bills: params.bills.map((bill) => ({ ...bill })),
    expenses: params.expenses.map((expense) => ({ ...expense })),
    categoryTargets: { ...(params.categoryTargets ?? {}) },
    totals,
    createdAt: archivedAt,
    archivedAt,
  }
}

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

const cadenceOptions: Array<{ value: PayCadence; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
]

const sortOptions: Array<{ value: SortMode; label: string }> = [
  { value: 'amount-desc', label: 'High to low amount' },
  { value: 'amount-asc', label: 'Low to high amount' },
  { value: 'date', label: 'Due date / date' },
  { value: 'name', label: 'Name A-Z' },
]

const currentPeriodItemFilterOptions: Array<{ value: CurrentPeriodItemFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'bills', label: 'Bills' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'set-asides', label: 'Set-asides' },
  { value: 'unpaid-bills', label: 'Unpaid bills' },
  { value: 'paid-bills', label: 'Paid bills' },
]

const categoryOrderOptions: Array<{ value: CategoryOrderMode; label: string }> = [
  { value: 'total-desc', label: 'Total high to low' },
  { value: 'custom', label: 'Custom order' },
]

// The computer gets the phone's tabs (Proposal 03, release 2); everything else lives under More.
const tabLabels: Array<{ key: MainTabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'activity', label: 'Money Out' },
  { key: 'plans', label: 'Plans' },
  { key: 'more', label: 'More' },
]

// Keep this order explicit so a future preference can reorder More without changing the screen model.
const moreMenuItems: Array<{ key: MoreMenuKey; label: string; helper: string }> = [
  {
    key: 'income',
    label: 'Paycheck',
    helper: 'Update paycheck income and pay period details.',
  },
  {
    key: 'recurring',
    label: 'Repeating items',
    helper: 'Save recurring bills and planned items, then apply them to a pay period.',
  },
  {
    key: 'history',
    label: 'History',
    helper: 'Review finished pay periods, search them and see insights.',
  },
  {
    key: 'trends',
    label: 'Trends & habits',
    helper: 'Streaks, moving categories and your spending days.',
  },
  {
    key: 'upcoming',
    label: 'Upcoming',
    helper: 'Bills, payday, renewals and goal dates in one list.',
  },
  {
    key: 'debt',
    label: 'Debt payoff',
    helper: 'Add your debts and see when you could be debt free.',
  },
  {
    key: 'goals',
    label: 'Savings goals',
    helper: 'Set a target, record what you put aside and see your progress.',
  },
  {
    key: 'subscriptions',
    label: 'Subscriptions',
    helper: 'See what your subscriptions cost each month and year, and when they renew.',
  },
  {
    key: 'import',
    label: 'Import transactions',
    helper: 'Bring in spending from a bank CSV file.',
  },
  {
    key: 'accounts',
    label: 'Accounts',
    helper: 'Checking, savings, credit cards and cash, with your net worth.',
  },
  {
    key: 'categories',
    label: 'Categories',
    helper: 'Review where bills and spending are grouped.',
  },
  {
    key: 'data',
    label: 'Data & backup',
    helper: 'Back up, restore, export spreadsheets, reset, and manage preferences.',
  },
  {
    key: 'help',
    label: 'Help',
    helper: 'Getting started, privacy, backups, and support.',
  },
]

const tabScreenLabels: Record<TabKey, string> = {
  overview: 'Overview',
  'quick-add': 'Quick Add',
  activity: 'Money Out',
  income: 'Paycheck',
  accounts: 'Accounts',
  plans: 'Plans',
  cashflow: '4-week cash flow',
  import: 'Import transactions',
  subscriptions: 'Subscriptions',
  goals: 'Savings goals',
  debt: 'Debt payoff',
  upcoming: 'Upcoming',
  trends: 'Trends & habits',
  categories: 'Categories',
  recurring: 'Repeating items',
  history: 'History',
  more: 'More',
  data: 'Data & backup',
  help: 'Help',
}

const initialPayPeriod = loadActiveBudgetPeriod()
const initialBills = loadBills()
const initialExpenses = loadExpenses()
const initialAccounts = loadAccounts()
const initialMerchantRules = loadMerchantRules()
const initialSubscriptions = loadSubscriptions()
const initialGoals = loadGoals()
const initialDebts = loadDebts()
const initialRecurringTemplates = loadRecurringTemplates()
const initialPayPeriodHistory = loadPayPeriodHistory()
const initialSortMode = loadSortMode()
const initialPreferences = loadPreferences()
const initialCustomCategories = loadCustomCategories()
const initialCategoryOrder = loadCategoryOrder(initialCustomCategories)
const initialCategoryOrderMode = loadCategoryOrderMode()
const initialCategoryTargets = loadCategoryTargets()
const initialAllCategories = getAllCategories(initialCustomCategories)
const initialHasMeaningfulLocalData =
  initialPayPeriod !== null ||
  initialBills.length > 0 ||
  initialExpenses.length > 0 ||
  initialAccounts.length > 0 ||
  initialRecurringTemplates.length > 0 ||
  initialPayPeriodHistory.length > 0 ||
  initialCustomCategories.length > 0 ||
  initialSortMode !== 'amount-desc' ||
  initialCategoryOrderMode !== 'total-desc' ||
  Object.keys(initialCategoryTargets).length > 0 ||
  initialCategoryOrder.length !== initialAllCategories.length ||
  initialCategoryOrder.some((category, index) => category !== initialAllCategories[index]) ||
  initialPreferences.defaultPayCadence !== DEFAULT_PREFERENCES.defaultPayCadence ||
  initialPreferences.defaultCategory !== DEFAULT_PREFERENCES.defaultCategory ||
  initialPreferences.quickAddDateBehavior !== DEFAULT_PREFERENCES.quickAddDateBehavior

const cloudConfig = getLeftlyCloudConfig()

function isValidTabKey(tab: string | null): tab is TabKey {
  return tab !== null && Object.prototype.hasOwnProperty.call(tabScreenLabels, tab)
}

function getInitialActiveTab(): ContentTabKey {
  if (!initialHasMeaningfulLocalData) {
    return 'overview'
  }

  const savedTab = loadActiveTab()
  // Bills and Expenses became part of Money Out (Proposal 03, release 2).
  if (savedTab === 'bill' || savedTab === 'expense') {
    return 'activity'
  }
  if (!isValidTabKey(savedTab)) {
    return 'overview'
  }

  return savedTab === 'quick-add' || savedTab === 'more' ? 'overview' : savedTab
}

function getDraftFromPeriod(period: BudgetPeriod | null, defaultCadence: PayCadence = DEFAULT_PREFERENCES.defaultPayCadence): PayPeriodDraft {
  return {
    cadence: period?.cadence ?? defaultCadence,
    income: period ? String(period.income) : '',
    startDate: period?.startDate ?? '',
    endDate: period?.endDate ?? '',
  }
}

function getBlankBillDraft(defaultCategory: BudgetCategory): BillDraft {
  return {
    name: '',
    amount: '',
    dueDate: '',
    category: defaultCategory,
  }
}

function getBlankExpenseDraft(defaultCategory: BudgetCategory): ExpenseDraft {
  return {
    name: '',
    amount: '',
    date: '',
    category: defaultCategory,
  }
}

function getQuickAddDateValue(preferences: LeftlyPreferences, payPeriod: BudgetPeriod | null) {
  if (preferences.quickAddDateBehavior === 'blank') {
    return ''
  }

  if (preferences.quickAddDateBehavior === 'pay-period-start') {
    return payPeriod?.startDate ?? ''
  }

  return formatIsoDate(new Date())
}

function formatCompactDateLabel(value: string) {
  return formatDateLabel(value)
}

function formatPlanSchedule(template: RecurringItemTemplate) {
  return formatRecurringScheduleLabel(template)
}

function getUpcomingRecurringBills(templates: RecurringItemTemplate[], bills: Bill[]) {
  const presentTemplateIds = new Set(
    bills.filter((bill) => bill.source === 'recurring' && bill.templateId).map((bill) => bill.templateId as string),
  )

  return templates.filter((template) => template.isActive && template.kind === 'bill' && !presentTemplateIds.has(template.id))
}

function sumCharges(charges: readonly SubscriptionCharge[]) {
  return Math.round(charges.reduce((sum, charge) => sum + charge.amount * 100, 0)) / 100
}

function createPayPeriodSnapshot(
  period: BudgetPeriod,
  bills: Bill[],
  expenses: Expense[],
  categoryTargets: CategoryTargets,
  reserves: SetAsideReserves = {},
  subscriptionTotal = 0,
): PayPeriodSnapshot {
  const archivedAt = new Date().toISOString()

  return {
    id: crypto.randomUUID(),
    label: formatHistoryPeriodLabel(period.startDate, period.endDate),
    cadence: period.cadence,
    startDate: period.startDate,
    endDate: period.endDate,
    income: period.income,
    baseIncome: period.baseIncome,
    rolloverAmount: period.rolloverAmount,
    rolloverApplied: period.rolloverApplied,
    bills: bills.map((bill) => ({ ...bill })),
    expenses: expenses.map((expense) => ({ ...expense })),
    categoryTargets: { ...categoryTargets },
    totals: calculatePayPeriodTotals(period, bills, expenses, reserves, subscriptionTotal),
    createdAt: archivedAt,
    archivedAt,
  }
}

function isCarriedOverBill(bill: Bill) {
  return Boolean(bill.carriedOverFromPayPeriodId)
}


function App() {
  const { isPlus, openUpgrade } = useEntitlement()
  const pwa = usePwaLifecycle()
  const landingBackupInputRef = useRef<HTMLInputElement | null>(null)
  const mainContentRef = useRef<HTMLDivElement | null>(null)
  const quickAddNameInputRef = useRef<HTMLInputElement | null>(null)
  const quickBillNameInputRef = useRef<HTMLInputElement | null>(null)
  const moreFirstItemRef = useRef<HTMLButtonElement | null>(null)
  const overlayTriggerRef = useRef<HTMLElement | null>(null)
  const hasMountedScreenTransitionRef = useRef(false)
  const [activeTab, setActiveTab] = useState<ContentTabKey>(getInitialActiveTab)
  const [moneyOutFilter, setMoneyOutFilter] = useState<MoneyOutFilter>('all')
  // A Money Out line opened its repeating item for editing (and Money Out is where to go back to afterwards).
  const [repeatingEditId, setRepeatingEditId] = useState<string | null>(null)
  // Money Out's "Add repeating bill" and "Add subscription" open those add forms; 0 means no request.
  const [repeatingAddRequest, setRepeatingAddRequest] = useState(0)
  const [subscriptionAddRequest, setSubscriptionAddRequest] = useState(0)
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const confirmationPreviousOverlayRef = useRef<ActiveOverlay>(null)
  const confirmationTriggerRef = useRef<HTMLElement | null>(null)
  const [screenTransitionPhase, setScreenTransitionPhase] = useState<'a' | 'b'>('a')
  const [payPeriod, setPayPeriod] = useState<BudgetPeriod | null>(initialPayPeriod)
  const [bills, setBills] = useState<Bill[]>(initialBills)
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses)
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts)
  const [merchantRules, setMerchantRules] = useState<MerchantRule[]>(initialMerchantRules)
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(initialSubscriptions)
  const [goals, setGoals] = useState<SavingsGoal[]>(initialGoals)
  const [debts, setDebts] = useState<Debt[]>(initialDebts)
  // Quick add remembers the last account used, so a daily purchase is two fields and a tap.
  const [quickAddAccountId, setQuickAddAccountId] = useState(() => loadLastExpenseAccountId())
  const [recurringTemplates, setRecurringTemplates] = useState<RecurringItemTemplate[]>(initialRecurringTemplates)
  const [payPeriodHistory, setPayPeriodHistory] = useState<PayPeriodSnapshot[]>(initialPayPeriodHistory)
  const [historyStartSnapshot, setHistoryStartSnapshot] = useState<PayPeriodSnapshot | null>(null)
  const [editingItem, setEditingItem] = useState<EditTarget | null>(null)
  const [preferences, setPreferences] = useState<LeftlyPreferences>(initialPreferences)
  const [sortMode, setSortMode] = useState<SortMode>(initialSortMode)
  const [categoryOrderMode, setCategoryOrderMode] = useState<CategoryOrderMode>(initialCategoryOrderMode)
  const [customCategories, setCustomCategories] = useState<BudgetCategory[]>(initialCustomCategories)
  const [categoryOrder, setCategoryOrder] = useState<BudgetCategory[]>(initialCategoryOrder)
  const [categoryTargets, setCategoryTargets] = useState<CategoryTargets>(initialCategoryTargets)
  // Categories start collapsed; people open the ones they care about.
  const [expandedCategories, setExpandedCategories] = useState<Set<BudgetCategory>>(() => new Set())
  const [isCategorySortOpen, setIsCategorySortOpen] = useState(false)
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false)
  // Deleting a single item happens right away; this offers a few seconds to take it back.
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null)
  // Target messages render beside the category list, not inside the collapsed Manage categories section.
  const [targetError, setTargetError] = useState('')
  const [targetStatus, setTargetStatus] = useState('')
  const [payPeriodDraft, setPayPeriodDraft] = useState<PayPeriodDraft>(() =>
    getDraftFromPeriod(initialPayPeriod, initialPreferences.defaultPayCadence),
  )
  const [billDraft, setBillDraft] = useState<BillDraft>(() => getBlankBillDraft(initialPreferences.defaultCategory))
  const [expenseDraft, setExpenseDraft] = useState<ExpenseDraft>(() => getBlankExpenseDraft(initialPreferences.defaultCategory))
  const [payPeriodError, setPayPeriodError] = useState('')
  const [billError, setBillError] = useState('')
  const [expenseError, setExpenseError] = useState('')
  const [incomeSuccess, setIncomeSuccess] = useState('')
  const [billSuccess, setBillSuccess] = useState('')
  const [expenseSuccess, setExpenseSuccess] = useState('')
  const [billStatus, setBillStatus] = useState('')
  // The little confirmation ("Bill added.") should not stay on screen forever.
  useEffect(() => {
    if (!billStatus) return undefined
    const timer = window.setTimeout(() => setBillStatus(''), 4000)
    return () => window.clearTimeout(timer)
  }, [billStatus])
  const [categoryStatus, setCategoryStatus] = useState('')
  const [dataMessage, setDataMessage] = useState('')
  const [dataError, setDataError] = useState('')
  const [isBackupReminderDismissed, setIsBackupReminderDismissed] = useState(false)
  const [moreSubmenu, setMoreSubmenu] = useState<'plans' | 'tools' | null>(null)
  const moreSubmenuTriggerRefs = useRef<Record<'plans' | 'tools', HTMLButtonElement | null>>({ plans: null, tools: null })
  const previousMoreSubmenuRef = useRef<'plans' | 'tools' | null>(null)
  // Moving between the More list and a sub-list swaps the focused button, so put focus back where it belongs.
  useEffect(() => {
    const previous = previousMoreSubmenuRef.current
    previousMoreSubmenuRef.current = moreSubmenu
    if (moreSubmenu) {
      moreFirstItemRef.current?.focus()
    } else if (previous) {
      moreSubmenuTriggerRefs.current[previous]?.focus()
    }
  }, [moreSubmenu])
  const [setupSuccess, setSetupSuccess] = useState(() =>
    getDurableStartupResult() === 'restored'
      ? 'Welcome back. Leftly restored your budget from this phone\'s app storage.'
      : getDurableStartupResult() === 'restore-failed'
        ? 'Leftly found a saved copy of your budget but could not load it, often because the phone is low on space. The copy is kept safe. Free up some space, then close and reopen Leftly.'
        : '',
  )
  const [billPlanMessage, setBillPlanMessage] = useState('')
  const [realAmountBillId, setRealAmountBillId] = useState<string | null>(null)
  const [newCustomCategoryName, setNewCustomCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [renamingCategory, setRenamingCategory] = useState<BudgetCategory | null>(null)
  const [renameCategoryDraft, setRenameCategoryDraft] = useState('')
  const [deletingCategory, setDeletingCategory] = useState<BudgetCategory | null>(null)
  const [deleteReplacementCategory, setDeleteReplacementCategory] = useState<BudgetCategory>(FALLBACK_CATEGORY)
  const [targetEditingCategory, setTargetEditingCategory] = useState<BudgetCategory | null>(null)
  const [targetDraft, setTargetDraft] = useState('')
  const [currentPeriodSearch, setCurrentPeriodSearch] = useState('')
  const [currentPeriodFilter, setCurrentPeriodFilter] = useState<CurrentPeriodItemFilter>('all')
  const [isImportingBackup, setIsImportingBackup] = useState(false)
  const [isSetupOpen, setIsSetupOpen] = useState(false)
  const [isApplyBillPlanOpen, setIsApplyBillPlanOpen] = useState(false)
  const [isStartNewPayPeriodOpen, setIsStartNewPayPeriodOpen] = useState(false)
  const [areQuickAddDetailsOpen, setAreQuickAddDetailsOpen] = useState(false)
  const [isQuickBillCategoryOpen, setIsQuickBillCategoryOpen] = useState(false)
  const [isOverviewCalendarOpen, setIsOverviewCalendarOpen] = useState(false)
  const [startNewPayPeriodInitialDraft, setStartNewPayPeriodInitialDraft] = useState<{
    income: string
    cadence: PayCadence
    startDate: string
    endDate: string
  } | null>(null)
  const [isCorrectingCurrentPeriodDates, setIsCorrectingCurrentPeriodDates] = useState(false)
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null)
  const [insightRange, setInsightRange] = useState<InsightRange>(() => (initialPayPeriodHistory.length < 6 ? 'all' : 6))
  const [forecastIncomeDraft, setForecastIncomeDraft] = useState('')
  const [forecastIncomeError, setForecastIncomeError] = useState('')
  const [planningHorizonLength, setPlanningHorizonLength] = useState<PlanningHorizonLength>(3)
  const [planningPlanFilter, setPlanningPlanFilter] = useState<PlanningPlanFilter>('all')
  const [includeForecastCarryover, setIncludeForecastCarryover] = useState(false)

  function requestConfirmation(confirmation: PendingConfirmation) {
    if (pendingConfirmation || isConfirming) {
      return
    }
    confirmationPreviousOverlayRef.current = activeOverlay === 'confirm-action' ? null : activeOverlay
    confirmationTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPendingConfirmation(confirmation)
    setActiveOverlay('confirm-action')
  }

  function cancelConfirmation() {
    setPendingConfirmation(null)
    setIsConfirming(false)
    const previousOverlay = confirmationPreviousOverlayRef.current
    confirmationPreviousOverlayRef.current = null
    setActiveOverlay(previousOverlay)
    window.setTimeout(() => confirmationTriggerRef.current?.focus(), 0)
  }

  function confirmPendingAction() {
    if (!pendingConfirmation || isConfirming) {
      return
    }
    setIsConfirming(true)
    pendingConfirmation.execute()
  }

  function finishConfirmation(nextOverlay: ActiveOverlay = null) {
    setPendingConfirmation(null)
    setIsConfirming(false)
    confirmationPreviousOverlayRef.current = null
    setActiveOverlay(nextOverlay)
    // Confirmed actions (new pay period, demo data, restore, reset) replace data; an old Undo must not apply to it.
    setUndoAction(null)
  }

  useEffect(() => {
    if (!isNativePlatform()) {
      return undefined
    }

    let removed = false
    let listener: { remove: () => Promise<void> } | null = null
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      // Any open slide-up panel closes first, including ones a screen opens itself (Accounts, Repeating items).
      if (closeTopOverlay()) {
        return
      }

      if (activeOverlay) {
        setActiveOverlay(null)
        setPendingConfirmation(null)
        setIsConfirming(false)
        setSelectedHistoryId(null)
        return
      }

      if (editingItem) {
        setEditingItem(null)
        return
      }

      if (isSetupOpen || isApplyBillPlanOpen || isStartNewPayPeriodOpen || isCorrectingCurrentPeriodDates) {
        setIsSetupOpen(false)
        setIsApplyBillPlanOpen(false)
        setIsStartNewPayPeriodOpen(false)
        setIsCorrectingCurrentPeriodDates(false)
        return
      }

      if (activeTab !== 'overview') {
        setActiveTab('overview')
        return
      }

      if (canGoBack) {
        window.history.back()
      } else {
        void CapacitorApp.exitApp()
      }
    }).then((nextListener) => {
      if (removed) {
        void nextListener.remove()
      } else {
        listener = nextListener
      }
    })

    return () => {
      removed = true
      if (listener) {
        void listener.remove()
      }
    }
  }, [activeOverlay, activeTab, editingItem, isApplyBillPlanOpen, isCorrectingCurrentPeriodDates, isSetupOpen, isStartNewPayPeriodOpen])

  useEffect(() => {
    if (!isNativePlatform()) {
      return undefined
    }

    const openExternalLink = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]')
      if (!anchor) {
        return
      }

      const url = new URL(anchor.href, window.location.href)
      if (url.protocol !== 'https:' || url.origin === window.location.origin) {
        return
      }

      event.preventDefault()
      void Browser.open({ url: url.href })
    }

    document.addEventListener('click', openExternalLink)
    return () => document.removeEventListener('click', openExternalLink)
  }, [])

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories])
  const resolvedCategoryOrder = useMemo(() => reconcileCategoryOrder(categoryOrder, customCategories), [categoryOrder, customCategories])
  const visibleExpandedCategories = useMemo(() => {
    const next = new Set<BudgetCategory>()
    for (const category of allCategories) {
      if (expandedCategories.has(category)) {
        next.add(category)
      }
    }

    return next
  }, [allCategories, expandedCategories])

  useEffect(() => {
    saveActiveBudgetPeriod(payPeriod)
  }, [payPeriod])

  useEffect(() => {
    if (payPeriod) {
      clearSetupDraft()
    }
  }, [payPeriod])

  useEffect(() => {
    saveActiveTab(activeTab)
  }, [activeTab])

  useEffect(() => {
    savePreferences(preferences)
  }, [preferences])

  useEffect(() => {
    saveCustomCategories(customCategories)
  }, [customCategories])

  useEffect(() => {
    saveBills(bills)
  }, [bills])

  useEffect(() => {
    saveExpenses(expenses)
  }, [expenses])

  useEffect(() => {
    saveAccounts(accounts)
  }, [accounts])

  useEffect(() => {
    saveMerchantRules(merchantRules)
  }, [merchantRules])

  useEffect(() => {
    saveSubscriptions(subscriptions)
  }, [subscriptions])

  useEffect(() => {
    saveGoals(goals)
  }, [goals])

  useEffect(() => {
    saveDebts(debts)
  }, [debts])

  useEffect(() => {
    saveLastExpenseAccountId(quickAddAccountId)
  }, [quickAddAccountId])

  useEffect(() => {
    saveRecurringTemplates(recurringTemplates)
  }, [recurringTemplates])

  useEffect(() => {
    savePayPeriodHistory(payPeriodHistory)
  }, [payPeriodHistory])

  useEffect(() => {
    saveSortMode(sortMode)
  }, [sortMode])

  useEffect(() => {
    saveCategoryOrder(resolvedCategoryOrder, customCategories)
  }, [customCategories, resolvedCategoryOrder])

  useEffect(() => {
    saveCategoryOrderMode(categoryOrderMode)
  }, [categoryOrderMode])

  useEffect(() => {
    saveCategoryTargets(categoryTargets)
  }, [categoryTargets])

  useEffect(() => {
    if (!incomeSuccess) {
      return undefined
    }

    const timer = window.setTimeout(() => setIncomeSuccess(''), 2500)
    return () => window.clearTimeout(timer)
  }, [incomeSuccess])

  useEffect(() => {
    if (!billSuccess) {
      return undefined
    }

    const timer = window.setTimeout(() => setBillSuccess(''), 2500)
    return () => window.clearTimeout(timer)
  }, [billSuccess])

  useEffect(() => {
    if (!expenseSuccess) {
      return undefined
    }

    const timer = window.setTimeout(() => setExpenseSuccess(''), 2500)
    return () => window.clearTimeout(timer)
  }, [expenseSuccess])

  useEffect(() => {
    // Start each screen at the top, including when setup opens or finishes on the Overview tab.
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [activeTab, isSetupOpen])

  useEffect(() => {
    if (!hasMountedScreenTransitionRef.current) {
      hasMountedScreenTransitionRef.current = true
      return
    }

    setScreenTransitionPhase((current) => (current === 'a' ? 'b' : 'a'))
  }, [activeTab])

  useEffect(() => {
    const contentNode = mainContentRef.current
    if (!contentNode) {
      return undefined
    }

    if (activeOverlay) {
      contentNode.setAttribute('aria-hidden', 'true')
      contentNode.setAttribute('inert', '')
    } else {
      contentNode.removeAttribute('aria-hidden')
      contentNode.removeAttribute('inert')
    }

    return () => {
      contentNode.removeAttribute('aria-hidden')
      contentNode.removeAttribute('inert')
    }
  }, [activeOverlay])

  useEffect(() => {
    if (activeTab !== 'history' && activeOverlay === 'history-detail') {
      const cleanupTimer = window.setTimeout(() => {
        setActiveOverlay(null)
        setSelectedHistoryId(null)
      }, 0)
      return () => window.clearTimeout(cleanupTimer)
    }
    return undefined
  }, [activeOverlay, activeTab])

  useEffect(() => {
    if (!dataMessage) {
      return undefined
    }

    const timer = window.setTimeout(() => setDataMessage(''), 3000)
    return () => window.clearTimeout(timer)
  }, [dataMessage])

  useEffect(() => {
    if (!dataError) {
      return undefined
    }

    const timer = window.setTimeout(() => setDataError(''), 5000)
    return () => window.clearTimeout(timer)
  }, [dataError])

  useEffect(() => {
    if (!setupSuccess) {
      return undefined
    }

    const timer = window.setTimeout(() => setSetupSuccess(''), 3000)
    return () => window.clearTimeout(timer)
  }, [setupSuccess])

  useEffect(() => {
    if (!billPlanMessage) {
      return undefined
    }

    const timer = window.setTimeout(() => setBillPlanMessage(''), 3000)
    return () => window.clearTimeout(timer)
  }, [billPlanMessage])

  useEffect(() => {
    if (!categoryStatus) {
      return undefined
    }

    const timer = window.setTimeout(() => setCategoryStatus(''), 3000)
    return () => window.clearTimeout(timer)
  }, [categoryStatus])

  // Subscription renewals inside this pay period come out of the paycheck like bills (Proposal 03).
  const subscriptionCharges = useMemo(
    () => subscriptionChargesInPeriod(subscriptions, payPeriod, [...bills, ...expenses]),
    [bills, expenses, payPeriod, subscriptions],
  )

  // One Money Out list; its lines add up to the same money out as the Overview.
  const moneyOutLines = useMemo(
    () => buildMoneyOutLines(bills, expenses, subscriptionCharges, allocateSetAsideCoverage(bills, expenses, readSetAsideReserves(recurringTemplates))),
    [bills, expenses, recurringTemplates, subscriptionCharges],
  )

  const totals = useMemo(() => {
    const income = payPeriod?.income ?? 0
    const result = calculatePayPeriodTotals({ income }, bills, expenses, readSetAsideReserves(recurringTemplates), sumCharges(subscriptionCharges))

    return {
      income,
      totalPlannedBills: result.totalBills,
      paidBills: result.paidBills,
      unpaidBills: result.unpaidBills,
      totalExpenses: result.totalExpenses,
      totalSetAside: result.totalSetAsides,
      coveredBySetAside: result.coveredBySetAside ?? 0,
      subscriptionCharges: result.subscriptionCharges ?? 0,
      leftover: result.leftover,
      safeToSpend: result.safeToSpend,
    }
  }, [bills, expenses, payPeriod, recurringTemplates, subscriptionCharges])

  const categorySummaries = useMemo<CategorySummary[]>(() => {
    const itemsByCategory = new Map<BudgetCategory, BudgetItem[]>()

    for (const category of allCategories) {
      itemsByCategory.set(category, [])
    }

    for (const bill of bills) {
      itemsByCategory.get(bill.category)?.push({
        id: bill.id,
        name: bill.name,
        amount: bill.amount,
        category: bill.category,
        kind: 'bill',
        dueDate: bill.dueDate,
        isPaid: bill.isPaid,
        paidDate: bill.paidDate,
        source: bill.source,
        templateId: bill.templateId,
        generatedForPeriodId: bill.generatedForPeriodId,
      })
    }

    for (const expense of expenses) {
      itemsByCategory.get(expense.category)?.push({
        id: expense.id,
        name: expense.name,
        amount: expense.amount,
        category: expense.category,
        kind: 'expense',
        date: expense.date,
        source: expense.source,
        templateId: expense.templateId,
        generatedForPeriodId: expense.generatedForPeriodId,
        isPlanned: expense.isPlanned,
        setAsideForTemplateId: expense.setAsideForTemplateId,
      })
    }

    const summaries = allCategories.map((category) => {
      const items = sortItems(itemsByCategory.get(category) ?? [], sortMode)
      const total = items.reduce((sum, item) => sum + item.amount, 0)
      const billCount = items.filter((item) => item.kind === 'bill').length
      const expenseCount = items.filter((item) => item.kind === 'expense').length
      const manualExpenseCount = items.filter((item) => item.kind === 'expense' && item.source !== 'recurring').length
      return { category, items, total, billCount, expenseCount, manualExpenseCount }
    })

    if (categoryOrderMode === 'custom') {
      const indexByCategory = new Map(resolvedCategoryOrder.map((category, index) => [category, index]))
      return [...summaries].sort(
        (a, b) => (indexByCategory.get(a.category) ?? 0) - (indexByCategory.get(b.category) ?? 0),
      )
    }

    return [...summaries].sort((a, b) => b.total - a.total || a.category.localeCompare(b.category))
  }, [allCategories, bills, categoryOrderMode, expenses, resolvedCategoryOrder, sortMode])

  const normalizedCurrentPeriodSearch = currentPeriodSearch.trim().toLocaleLowerCase()
  const visibleCategorySummaries = useMemo<CategorySummary[]>(() => {
    return categorySummaries
      .map((summary) => {
        const items = summary.items.filter((item) => {
          if (!matchesCurrentPeriodFilter(item, currentPeriodFilter)) {
            return false
          }

          if (!normalizedCurrentPeriodSearch) {
            return true
          }

          return `${item.name} ${item.category}`.toLocaleLowerCase().includes(normalizedCurrentPeriodSearch)
        })

        if (items.length === 0) {
          return null
        }

        return {
          ...summary,
          items,
          total: items.reduce((sum, item) => sum + item.amount, 0),
          billCount: items.filter((item) => item.kind === 'bill').length,
          expenseCount: items.filter((item) => item.kind === 'expense').length,
          manualExpenseCount: items.filter((item) => item.kind === 'expense' && item.source !== 'recurring').length,
        }
      })
      .filter((summary): summary is CategorySummary => summary !== null)
  }, [categorySummaries, currentPeriodFilter, normalizedCurrentPeriodSearch])

  const categoryTargetProgress = useMemo(
    () => calculateCategoryTargetProgress(categoryTargets, expenses, allCategories),
    [allCategories, categoryTargets, expenses],
  )

  const categoryTargetProgressByCategory = useMemo(
    () => new Map(categoryTargetProgress.map((progress) => [progress.category, progress])),
    [categoryTargetProgress],
  )

  const recurringTemplateById = useMemo(
    () => new Map(recurringTemplates.map((template) => [template.id, template])),
    [recurringTemplates],
  )

  const upcomingRecurringBills = useMemo(
    () => getUpcomingRecurringBills(recurringTemplates, bills),
    [bills, recurringTemplates],
  )
  const hasActiveBillPlanItems = useMemo(
    () => recurringTemplates.some((template) => template.isActive),
    [recurringTemplates],
  )
  const planningPlanNames = useMemo(() => getPlanningPlanNames(recurringTemplates), [recurringTemplates])
  // Set-aside money each Repeating item will have saved once this pay period's set-asides and bills are counted.
  const closingReserves = useMemo(
    () => readSetAsideReserves(closeSetAsideReserves(recurringTemplates, bills, expenses)),
    [bills, expenses, recurringTemplates],
  )
  // The same, when every unpaid bill moves to the next pay period: their money stays saved for them.
  const carryoverClosingReserves = useMemo(
    () =>
      readSetAsideReserves(
        closeSetAsideReserves(recurringTemplates, bills, expenses, new Set(bills.filter((bill) => !bill.isPaid).map((bill) => bill.id))),
      ),
    [bills, expenses, recurringTemplates],
  )
  // A group that no longer exists (or has no active items) must not silently hide everything.
  const effectivePlanningPlanFilter: PlanningPlanFilter =
    planningPlanFilter === 'all' || (planningPlanNames.length > 1 && planningPlanNames.includes(planningPlanFilter)) ? planningPlanFilter : 'all'
  const planningHorizon = useMemo(
    () => buildPlanningHorizon({
      activePayPeriod: payPeriod,
      templates: recurringTemplates,
      horizonLength: planningHorizonLength,
      planFilter: effectivePlanningPlanFilter,
      startingReserves: closingReserves,
    }),
    [closingReserves, effectivePlanningPlanFilter, payPeriod, planningHorizonLength, recurringTemplates],
  )

  const recentActivity = useMemo(() => buildRecentActivity(bills, expenses), [bills, expenses])
  const recurringBills = useMemo(() => bills.filter((bill) => bill.source === 'recurring'), [bills])
  const recurringBillSummary = useMemo(() => summarizeBillPayments(recurringBills), [recurringBills])
  const billPaymentSummary = useMemo(() => summarizeBillPayments(bills), [bills])
  // Re-read at midnight and when the app returns to the foreground, so overdue / due-today stay right.
  const today = useLocalToday()
  const dueSoonBills = useMemo<DueSoonBillRow[]>(() => {
    if (!payPeriod) {
      return []
    }

    const todayStart = parseLocalDate(today)
    const soonEnd = addDays(todayStart, 7)
    const currentPeriodKey = getRecurringPeriodKey(payPeriod)
    const dueSoonOrder: Record<DueSoonBillRow['status'], number> = {
      Overdue: 0,
      'Due today': 1,
      'Due in next 7 days': 2,
    }

    return bills
      .filter((bill) => {
        if (bill.isPaid || !bill.dueDate) {
          return false
        }

        return bill.source !== 'recurring' || bill.generatedForPeriodId === currentPeriodKey || !bill.generatedForPeriodId
      })
      .flatMap<DueSoonBillRow>((bill) => {
        const dueDate = parseLocalDate(bill.dueDate)
        if (Number.isNaN(dueDate.getTime()) || dueDate > soonEnd) {
          return []
        }
        const template = bill.templateId ? recurringTemplateById.get(bill.templateId) : undefined

        let status: DueSoonBillRow['status']
        let statusTone: DueSoonBillRow['statusTone']

        if (dueDate < todayStart) {
          status = 'Overdue'
          statusTone = 'rose'
        } else if (dueDate.getTime() === todayStart.getTime()) {
          status = 'Due today'
          statusTone = 'cyan'
        } else {
          status = 'Due in next 7 days'
          statusTone = 'amber'
        }

        return [{
          bill,
          status,
          statusTone,
          dueDateLabel: dueSoonDateFormatter.format(dueDate),
          scheduleLabel: template ? formatPlanSchedule(template) : undefined,
          planName: template ? normalizeRecurringPlanName(template.planName) : undefined,
        }]
      })
      .sort(
        (left, right) =>
          dueSoonOrder[left.status] - dueSoonOrder[right.status] ||
          parseLocalDate(left.bill.dueDate).getTime() - parseLocalDate(right.bill.dueDate).getTime() ||
          left.bill.name.localeCompare(right.bill.name),
      )
  }, [bills, payPeriod, recurringTemplateById, today])

  const spendingBreakdown = useMemo<{ slices: BreakdownSlice[]; total: number }>(() => {
    if (!payPeriod || expenses.length === 0) {
      return { slices: [], total: 0 }
    }

    const byCategory = new Map<string, number>()
    for (const expense of expenses) {
      byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount)
    }

    const sorted = [...byCategory.entries()]
      .filter(([, value]) => value > 0)
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    const total = sorted.reduce((sum, [, value]) => sum + value, 0)
    const top = sorted.slice(0, 5).map(([label, value]) => ({ label, value }))
    const otherTotal = sorted.slice(5).reduce((sum, [, value]) => sum + value, 0)

    return { slices: otherTotal > 0 ? [...top, { label: 'Other', value: otherTotal }] : top, total }
  }, [expenses, payPeriod])

  const quickAddSuggestions = useMemo(
    () => buildQuickAddSuggestions({ activeExpenses: expenses, payPeriodHistory, currentCategories: allCategories }),
    [allCategories, expenses, payPeriodHistory],
  )

  const quickAddCategorySuggestions = useMemo(() => {
    const suggestions = new Set<BudgetCategory>([preferences.defaultCategory])

    for (const expense of quickAddSuggestions) {
      suggestions.add(expense.category)
      if (suggestions.size >= 5) {
        break
      }
    }

    if (suggestions.size < 5) {
      for (const expense of expenses) {
        suggestions.add(expense.category)
        if (suggestions.size >= 5) {
          break
        }
      }
    }

    return [...suggestions]
  }, [expenses, preferences.defaultCategory, quickAddSuggestions])

  const currentPayPeriodReview = useMemo(() => {
    if (!payPeriod) {
      return null
    }

    const categories = new Map<BudgetCategory, { total: number; count: number }>()
    for (const expense of expenses) {
      const current = categories.get(expense.category)
      if (current) {
        current.total += expense.amount
        current.count += 1
      } else {
        categories.set(expense.category, { total: expense.amount, count: 1 })
      }
    }

    const topCategory = [...categories.entries()].sort((left, right) => right[1].total - left[1].total || left[0].localeCompare(right[0]))[0]

    return {
      periodLabel: formatHistoryPeriodLabel(payPeriod.startDate, payPeriod.endDate),
      income: payPeriod.income,
      totalBills: totals.totalPlannedBills,
      paidBillsCount: bills.filter((bill) => bill.isPaid).length,
      unpaidBillsCount: bills.filter((bill) => !bill.isPaid).length,
      unpaidBills: bills
        .filter((bill) => !bill.isPaid)
        .slice()
        .sort(
          (left, right) =>
            parseLocalDate(left.dueDate).getTime() - parseLocalDate(right.dueDate).getTime() ||
            left.category.localeCompare(right.category) ||
            left.name.localeCompare(right.name),
        ),
      totalExpenses: totals.totalExpenses,
      totalSetAsides: totals.totalSetAside,
      leftover: totals.leftover,
      setAsideCoverage: Object.fromEntries(allocateSetAsideCoverage(bills, expenses, readSetAsideReserves(recurringTemplates))),
      topCategory: topCategory
        ? {
            category: topCategory[0],
            total: topCategory[1].total,
          }
        : null,
    }
  }, [bills, expenses, payPeriod, recurringTemplates, totals])

  const selectedHistorySnapshot = useMemo(
    () => payPeriodHistory.find((snapshot) => snapshot.id === selectedHistoryId) ?? null,
    [payPeriodHistory, selectedHistoryId],
  )
  const payPeriodInsights = useMemo(
    () => buildPayPeriodInsights(payPeriodHistory, insightRange),
    [insightRange, payPeriodHistory],
  )

  const forecast = useMemo(
    () => buildForecast({
      period: payPeriod,
      templates: recurringTemplates,
      unpaidBills: bills,
      expectedIncome: payPeriod?.income,
      includeCarryover: includeForecastCarryover,
      startingReserves: includeForecastCarryover ? carryoverClosingReserves : closingReserves,
    }),
    [bills, carryoverClosingReserves, closingReserves, includeForecastCarryover, payPeriod, recurringTemplates],
  )

  // Overview "Coming up": besides this pay period's bills (listed with Mark paid), the payday, renewals,
  // goal dates, and repeating bills for the next paycheck that fall in the next 7 days.
  const overviewUpcomingExtras = useMemo(
    () =>
      buildUpcoming({ bills, payPeriod, subscriptions, goals, windowDays: UPCOMING_CARD_DAYS, nextPaycheckBills: forecast.projectedBills }).filter(
        (item) => item.kind !== 'bill',
      ),
    [bills, forecast.projectedBills, goals, payPeriod, subscriptions],
  )

  const defaultForecastIncome = payPeriod?.income ?? 0

  // Forecast and target insights are Plus look-ahead. Overdue and due-soon warnings are always built and shown.
  const smartInsightInput = {
    dueSoon: dueSoonBills.map((item) => ({ status: item.status, amount: item.bill.amount })),
    spendingSlices: spendingBreakdown.slices.map((slice) => ({ label: slice.label, value: slice.value })),
    spendingTotal: spendingBreakdown.total,
    targetsOver: categoryTargetProgress.filter((item) => item.status === 'Over target').map((item) => item.category),
    targetsClose: categoryTargetProgress.filter((item) => item.status === 'Getting close' || item.status === 'At target').map((item) => item.category),
    forecast: forecast.available ? { available: true, projectedLeft: forecast.projectedLeft } : null,
    formatCurrency,
  }
  const smartInsights = buildSmartInsights(smartInsightInput, { includePlusInsights: isPlus })
  const hasLockedInsights = !isPlus && buildSmartInsights(smartInsightInput).some(isPlusInsight)

  function importTransactions(newExpenses: Expense[], nextRules: MerchantRule[]) {
    if (newExpenses.length === 0) return
    const ids = new Set(newExpenses.map((expense) => expense.id))
    const previousRules = merchantRules
    setExpenses((current) => [...newExpenses, ...current])
    setMerchantRules(nextRules)
    offerUndo(`Imported ${newExpenses.length} ${newExpenses.length === 1 ? 'expense' : 'expenses'}.`, () => {
      setExpenses((current) => current.filter((expense) => !ids.has(expense.id)))
      setMerchantRules(previousRules)
    })
  }

  function undoImport(batchId: string) {
    const removed = expenses.filter((expense) => expense.importBatchId === batchId)
    if (removed.length === 0) return
    setExpenses((current) => current.filter((expense) => expense.importBatchId !== batchId))
    offerUndo(`Removed ${removed.length} imported ${removed.length === 1 ? 'expense' : 'expenses'}.`, () => {
      setExpenses((current) => [...removed, ...current])
    })
  }

  function handleInsightAction(action: InsightAction) {
    if (action === 'forecast') openForecast()
    else if (action === 'bills') openMoneyOut('bills')
    else setActiveTab('categories')
  }

  function openForecast() {
    if (!isPlus) {
      openUpgrade()
      return
    }
    if (activeOverlay) return
    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setForecastIncomeDraft(String(defaultForecastIncome))
    setForecastIncomeError('')
    setIncludeForecastCarryover(false)
    setActiveOverlay('forecast')
  }

  function closeForecast() {
    setActiveOverlay(null)
    setForecastIncomeDraft('')
    setForecastIncomeError('')
    setIncludeForecastCarryover(false)
    window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
  }

  function openPlanningHorizon() {
    if (!isPlus) {
      openUpgrade()
      return
    }
    if (activeOverlay) return
    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPlanningHorizonLength(3)
    setPlanningPlanFilter('all')
    setActiveOverlay('planning-horizon')
  }

  function closePlanningHorizon() {
    setActiveOverlay(null)
    setPlanningHorizonLength(3)
    setPlanningPlanFilter('all')
    window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
  }

  function updateForecastIncome(value: string) {
    setForecastIncomeDraft(value)
    if (value.trim() === '' || parseForecastIncome(value) === null) {
      setForecastIncomeError('Enter a non-negative amount, such as $1,250.00.')
    } else {
      setForecastIncomeError('')
    }
  }

  const forecastScenarioIncome = parseForecastIncome(forecastIncomeDraft) ?? defaultForecastIncome
  const forecastScenario = useMemo(
    () => buildForecast({
      period: payPeriod,
      templates: recurringTemplates,
      unpaidBills: bills,
      expectedIncome: forecastScenarioIncome,
      includeCarryover: includeForecastCarryover,
      startingReserves: includeForecastCarryover ? carryoverClosingReserves : closingReserves,
    }),
    [bills, carryoverClosingReserves, closingReserves, forecastScenarioIncome, includeForecastCarryover, payPeriod, recurringTemplates],
  )

  useEffect(() => {
    if (activeOverlay === 'history-detail' && !selectedHistorySnapshot) {
      const cleanupTimer = window.setTimeout(() => {
        setActiveOverlay(null)
        setSelectedHistoryId(null)
      }, 0)
      return () => window.clearTimeout(cleanupTimer)
    }
    return undefined
  }, [activeOverlay, selectedHistorySnapshot])

  const backupSummary = useMemo(
    () =>
      getLeftlyBackupSummary({
        activeBudgetPeriod: payPeriod,
        bills,
        expenses,
        recurringTemplates,
        payPeriodHistory,
        categoryTargets,
        categoryOrder: resolvedCategoryOrder,
        customCategories,
        preferences,
        accounts,
      }),
    [payPeriod, bills, expenses, recurringTemplates, payPeriodHistory, categoryTargets, resolvedCategoryOrder, customCategories, preferences, accounts],
  )

  const bottomNavForTab = (tab: ContentTabKey): MainTabKey => (tab === 'overview' || tab === 'activity' || tab === 'plans' ? tab : tab === 'cashflow' ? 'plans' : 'more')
  const activeBottomNavTab: MainTabKey = !activeOverlay
    ? bottomNavForTab(activeTab)
    : activeOverlay === 'quick-add' || activeOverlay === 'more'
      ? activeOverlay
      : activeOverlay === 'quick-bill'
        ? 'overview'
        : activeOverlay === 'forecast' || activeOverlay === 'planning-horizon'
          ? activeTab === 'plans'
            ? 'plans'
            : activeOverlay === 'forecast'
              ? 'overview'
              : 'more'
          : bottomNavForTab(activeTab)

  const isBlockingInteraction = Boolean(
    activeOverlay || editingItem || isSetupOpen || isApplyBillPlanOpen || isStartNewPayPeriodOpen || isCorrectingCurrentPeriodDates,
  )

  const deleteCategoryCounts = useMemo(() => {
    if (!deletingCategory) {
      return null
    }

    return getCategoryReferenceCounts(
      {
        bills,
        expenses,
        recurringTemplates,
        payPeriodHistory,
        categoryTargets,
        preferences,
        setupDraft: payPeriod ? null : loadRawSetupDraft(payPeriod),
      },
      deletingCategory,
    )
  }, [bills, categoryTargets, deletingCategory, expenses, payPeriod, payPeriodHistory, preferences, recurringTemplates])

  const deleteCategorySummary = useMemo(() => {
    if (!deleteCategoryCounts) {
      return null
    }

    const currentReferenceCount =
      deleteCategoryCounts.activeBills +
      deleteCategoryCounts.activeExpenses +
      deleteCategoryCounts.recurringTemplates +
      deleteCategoryCounts.preferences +
      deleteCategoryCounts.setupDraft
    const historicalReferenceCount = deleteCategoryCounts.historyBills + deleteCategoryCounts.historyExpenses

    return {
      currentReferenceCount,
      historicalReferenceCount,
      activeTargetCount: deleteCategoryCounts.activeTargets,
      historicalTargetSnapshotCount: deleteCategoryCounts.historyTargetSnapshots,
      requiresReplacement: currentReferenceCount + historicalReferenceCount > 0,
    }
  }, [deleteCategoryCounts])

  function formatCurrency(value: number) {
    return currencyFormatter.format(value)
  }

  function openSetup() {
    setActiveTab('overview')
    setIsSetupOpen(true)
    setSetupSuccess('')
  }

  function openBillPlanApply() {
    if (!payPeriod || !hasActiveBillPlanItems) {
      return
    }

    setIsApplyBillPlanOpen(true)
    setBillPlanMessage('')
  }

  function getBackupFilename() {
    return `leftly-backup-${localToday()}.json`
  }

  function getCsvDateSuffix(value?: string) {
    return (value ?? localToday()).slice(0, 10)
  }

  async function exportCurrentPeriodCsv() {
    const csv = createCurrentPeriodCsv({
      payPeriod,
      bills,
      expenses,
      categoryTotals: categorySummaries.map((summary) => ({ category: summary.category, total: summary.total })),
      totals,
    })

    await downloadCsv(`leftly-current-period-${getCsvDateSuffix(payPeriod?.startDate)}.csv`, csv)
  }

  async function exportHistorySnapshotCsv(snapshot: PayPeriodSnapshot) {
    const csv = createHistorySnapshotCsv(snapshot)
    await downloadCsv(`leftly-period-${getCsvDateSuffix(snapshot.startDate)}.csv`, csv)
  }

  async function exportAllHistoryCsv() {
    const csv = createAllHistoryCsv(payPeriodHistory)
    await downloadCsv(`leftly-history-${getCsvDateSuffix()}.csv`, csv)
  }

  function handleFinishSetup(result: { period: BudgetPeriod; recurringTemplates?: RecurringItemTemplate[]; subscriptions?: Subscription[] }) {
    if (result.subscriptions && result.subscriptions.length > 0) {
      const added = result.subscriptions
      setSubscriptions((current) => [...current, ...added])
    }
    const setupTemplates = result.recurringTemplates ?? []
    const templatesToGenerate = setupTemplates.length > 0 ? [...setupTemplates, ...recurringTemplates] : recurringTemplates
    const generated = generateRecurringItems({
      templates: templatesToGenerate,
      period: result.period,
      existingBills: [],
      existingExpenses: [],
    })

    clearSetupDraft()
    setPayPeriod(result.period)
    setPayPeriodDraft(getDraftFromPeriod(result.period))
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(generated.bills)
    setExpenses(generated.expenses)
    setRecurringTemplates(generated.templates)
    setExpandedCategories(new Set())
    setActiveTab('overview')
    setIsSetupOpen(false)
    if (setupTemplates.length > 0) {
      const setupTemplateIds = new Set(setupTemplates.map((template) => template.id))
      const savedLabel = `${setupTemplates.length} Repeating item${setupTemplates.length === 1 ? '' : 's'}`
      const savedVerb = setupTemplates.length === 1 ? 'was' : 'were'
      const billAddedCount = generated.bills.filter((bill) => bill.templateId && setupTemplateIds.has(bill.templateId)).length
      const setAsideAddedCount = generated.expenses.filter(
        (expense) => expense.setAsideForTemplateId && setupTemplateIds.has(expense.setAsideForTemplateId),
      ).length

      if (billAddedCount > 0 || setAsideAddedCount > 0) {
        setSetupSuccess(`First paycheck ready. ${savedLabel} ${savedVerb} saved.`)
      } else {
        setSetupSuccess(`First paycheck ready. ${savedLabel} ${savedVerb} saved for later.`)
      }
    } else {
      setSetupSuccess('First paycheck ready.')
    }
    setPayPeriodError('')
    setBillError('')
    setExpenseError('')
    setIncomeSuccess('')
    setBillSuccess('')
    setExpenseSuccess('')
    setBillStatus('')
    setDataMessage('')
    setDataError('')
  }

  function handleApplyBillPlan(result: { bills: Bill[]; expenses: Expense[]; templates: RecurringItemTemplate[] }) {
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(result.bills)
    setExpenses(result.expenses)
    setRecurringTemplates(result.templates)
    setIsApplyBillPlanOpen(false)

    const addedBills = result.bills.length - bills.length
    const addedExpenses = result.expenses.length - expenses.length
    if (addedBills > 0 || addedExpenses > 0) {
      setBillPlanMessage(
        `Repeating items applied. Added ${addedBills} bill${addedBills === 1 ? '' : 's'} and ${addedExpenses} expense${addedExpenses === 1 ? '' : 's'} to this pay period.`,
      )
    } else {
      setBillPlanMessage('Repeating items reviewed. No new items were added to this pay period.')
    }
  }

  async function exportBackup() {
    setDataError('')
    setDataMessage('')

    const backup = buildLeftlyBackup({
      activeBudgetPeriod: payPeriod,
      bills,
      expenses,
      recurringTemplates,
      payPeriodHistory,
      categoryTargets,
      categoryOrder: resolvedCategoryOrder,
      customCategories,
      categoryOrderMode,
      sortMode,
      preferences,
      accounts,
      merchantRules,
      subscriptions,
      goals,
      debts,
    })

    const filename = getBackupFilename()
    try {
      const shared = await downloadTextFile(filename, serializeLeftlyBackup(backup), 'application/json')
      if (!shared) {
        // Cancelled share sheet: nothing was saved, so do not record a backup.
        setDataMessage('Backup not saved. Tap Save backup again when you are ready.')
        return false
      }
    } catch {
      setDataError('We could not prepare that export. Your budget data was not changed.')
      return false
    }
    recordJsonExportInitiated()
    setDataMessage(
      `JSON export initiated from this device as ${filename}. Save the file somewhere outside the browser before resetting data or switching devices.`,
    )
    return true
  }

  async function saveBackupFromReminder() {
    const saved = await exportBackup()
    // Only hide the card once the file was really saved or shared; if it was cancelled the card stays.
    if (!saved) {
      // Show it here on Overview (the Data & backup message is not visible from this screen).
      setSetupSuccess('Backup not saved. It may have been cancelled. Tap Save backup to try again, or use More > Data & backup.')
      return
    }
    setIsBackupReminderDismissed(true)
    setSetupSuccess('Backup saved. Keep it somewhere outside this phone, like Google Drive or your email.')
  }

  function snoozeBackupReminderFromOverview() {
    snoozeBackupReminder()
    setIsBackupReminderDismissed(true)
  }

  async function importBackupFile(file: File | null) {
    setDataError('')
    setDataMessage('')
    setIsImportingBackup(true)

    try {
      if (!file) {
        setDataError('Please choose a backup file.')
        return
      }

      let text = ''
      try {
        text = await file.text()
      } catch {
        setDataError('We could not read that file.')
        return
      }

      const parsed = parseLeftlyBackupJson(text)
      if (!parsed.ok) {
        setDataError(parsed.error)
        return
      }

      const preview = buildRestorePreview({ source: 'json', backup: parsed.backup, current: backupSummary, sourceLabel: file.name })
      requestConfirmation({
        kind: 'import',
        title: 'Import and replace local data',
        description: `Review this validated JSON backup before replacing all current Leftly data on this device.`,
        details: [
          { label: 'Filename', value: file.name },
          { label: 'Backup format', value: preview.backupFormat },
          { label: 'Backup timestamp', value: preview.exportedAt ? formatRecoveryTimestamp(preview.exportedAt) : 'Time unavailable' },
          { label: 'Active pay period', value: preview.activePayPeriod.present ? preview.activePayPeriod.range ?? 'Present' : 'None' },
          ...preview.comparison.map((row) => ({ label: row.label, value: `Current: ${row.current} · Incoming: ${row.incoming}` })),
          { label: 'Replacement scope', value: preview.replacementScope.join(', ') },
          ...(preview.warnings.length > 0 ? [{ label: 'Notes', value: preview.warnings.join(' ') }] : []),
          { label: 'Before importing', value: 'Export your current data first if you may need it later.' },
        ],
        confirmLabel: 'Import and replace local data',
        execute: () => {
          const result = restoreLeftlyBackup(parsed.backup)
          if (!result.ok) {
            setDataError(result.error)
            setDataMessage('')
            finishConfirmation()
            return
          }
          recordRestore('json')
          clearSetupDraft()
          reloadLocalStateFromStorage()
          setPayPeriodError('')
          setBillError('')
          setExpenseError('')
          setIncomeSuccess('')
          setBillSuccess('')
          setExpenseSuccess('')
          setBillStatus('')
          setDataMessage('Backup restored.')
          finishConfirmation()
        },
      })
    } finally {
      setIsImportingBackup(false)
    }
  }

  function resetDrafts(nextPreferences: LeftlyPreferences = preferences) {
    setPayPeriodDraft(getDraftFromPeriod(null, nextPreferences.defaultPayCadence))
    setBillDraft(getBlankBillDraft(nextPreferences.defaultCategory))
    setExpenseDraft(getBlankExpenseDraft(nextPreferences.defaultCategory))
    setPayPeriodError('')
    setBillError('')
    setExpenseError('')
    setIncomeSuccess('')
    setBillSuccess('')
    setExpenseSuccess('')
    setBillStatus('')
  }

  function handleSavePayPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPayPeriodError('')

    const income = Number(payPeriodDraft.income)

    if (!payPeriodDraft.startDate) {
      setPayPeriodError('Choose a start date.')
      return
    }

    if (!payPeriodDraft.endDate) {
      setPayPeriodError('Choose an end date.')
      return
    }

    if (payPeriodDraft.endDate < payPeriodDraft.startDate) {
      setPayPeriodError('Choose an end date on or after the start date.')
      return
    }

    if (!Number.isFinite(income) || income <= 0) {
      setPayPeriodError('Enter a paycheck amount greater than $0.')
      return
    }

    const datesDifferFromActivePeriod = Boolean(
      payPeriod && (payPeriodDraft.startDate !== payPeriod.startDate || payPeriodDraft.endDate !== payPeriod.endDate),
    )
    if (datesDifferFromActivePeriod && !isCorrectingCurrentPeriodDates) {
      setPayPeriodError('These dates are different from your active pay period. Use Start new pay period to save the current period to History before beginning the next one.')
      return
    }

    const nextPeriod: BudgetPeriod = {
      cadence: payPeriodDraft.cadence,
      income,
      startDate: payPeriodDraft.startDate,
      endDate: payPeriodDraft.endDate,
    }

    setPayPeriod(nextPeriod)
    setPayPeriodDraft(getDraftFromPeriod(nextPeriod))
    setIsCorrectingCurrentPeriodDates(false)
    setIncomeSuccess(
      payPeriod
        ? isCorrectingCurrentPeriodDates
          ? 'Current pay period dates corrected. No History snapshot was created.'
          : 'Current pay period updated.'
        : 'First pay period started.',
    )
  }

  function addBillFromDraft(draft: BillDraft) {
    const result = createManualBill(draft)

    if (!result.ok) {
      setBillError(result.error)
      return false
    }

    setBills((current) => [result.item, ...current])
    return true
  }

  function openMoneyOut(filter: MoneyOutFilter = 'all') {
    setMoneyOutFilter(filter)
    setActiveTab('activity')
  }

  function handleQuickAddBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBillError('')
    setBillSuccess('')

    if (!addBillFromDraft(billDraft)) return

    setBillDraft({ name: '', amount: '', dueDate: '', category: billDraft.category })
    setBillStatus('Bill added.')
    // Stay on Money Out when the sheet was opened from there; otherwise show the result on Overview.
    if (activeTab !== 'activity') setActiveTab('overview')
    setActiveOverlay(null)
    window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
  }

  function addExpenseFromDraft(draft: ExpenseDraft) {
    const result = createManualExpense(draft)

    if (!result.ok) {
      setExpenseError(result.error)
      return false
    }

    const accountId = accounts.some((account) => account.id === quickAddAccountId) ? quickAddAccountId : undefined
    setExpenses((current) => [accountId ? { ...result.item, accountId } : result.item, ...current])

    return true
  }

  function openQuickAddExpense() {
    if (!payPeriod) {
      return
    }

    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelectedHistoryId(null)
    setActiveOverlay('quick-add')
    setExpenseError('')
    setExpenseSuccess('')
    setAreQuickAddDetailsOpen(false)
    setExpenseDraft((current) => ({
      ...current,
      date: getQuickAddDateValue(preferences, payPeriod),
    }))
  }

  function openQuickAddBill() {
    if (!payPeriod) return

    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setActiveOverlay('quick-bill')
    setBillError('')
    setBillSuccess('')
    setBillDraft(getBlankBillDraft(preferences.defaultCategory))
    setIsQuickBillCategoryOpen(false)
  }

  function closeQuickAddBill() {
    setBillError('')
    setActiveOverlay(null)
    window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
  }

  function openMoreMenu() {
    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelectedHistoryId(null)
    setMoreSubmenu(null)
    setActiveOverlay('more')
  }

  function openHistorySnapshot(id: string) {
    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelectedHistoryId(id)
    setActiveOverlay('history-detail')
  }

  function openPayPeriodInsights() {
    if (!isPlus) {
      openUpgrade()
      return
    }
    if (activeOverlay || payPeriodHistory.length === 0) return
    overlayTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelectedHistoryId(null)
    setInsightRange(payPeriodHistory.length < 6 ? 'all' : 6)
    setActiveOverlay('insights')
  }

  function closePayPeriodInsights() {
    setActiveOverlay(null)
    window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
  }

  function closeHistorySnapshot(restoreFocus = true) {
    setActiveOverlay(null)
    setSelectedHistoryId(null)
    if (restoreFocus) {
      window.setTimeout(() => overlayTriggerRef.current?.focus(), 0)
    }
  }

  function useHistorySnapshotAsStartingPoint(snapshot: PayPeriodSnapshot) {
    closeHistorySnapshot(false)
    setHistoryStartSnapshot(snapshot)
  }

  function openMoreScreen(key: MoreMenuKey) {
    setActiveOverlay(null)
    setActiveTab(key)
  }

  function handlePreferencesChange(nextPreferences: LeftlyPreferences) {
    setPreferences(nextPreferences)

    if (!payPeriod) {
      setPayPeriodDraft((current) => ({ ...current, cadence: nextPreferences.defaultPayCadence }))
    }

    setBillDraft((current) =>
      current.name || current.amount || current.dueDate || current.category === nextPreferences.defaultCategory
        ? current
        : { ...current, category: nextPreferences.defaultCategory },
    )
    setExpenseDraft((current) =>
      current.name || current.amount || current.date || current.category === nextPreferences.defaultCategory
        ? current
        : { ...current, category: nextPreferences.defaultCategory },
    )
  }

  function syncCategoryInDrafts(fromCategory: BudgetCategory, toCategory: BudgetCategory) {
    setBillDraft((current) => (current.category === fromCategory ? { ...current, category: toCategory } : current))
    setExpenseDraft((current) => (current.category === fromCategory ? { ...current, category: toCategory } : current))
    setEditingItem((current) => {
      if (!current || current.item.category !== fromCategory) {
        return current
      }

      return {
        ...current,
        item: {
          ...current.item,
          category: toCategory,
        },
      } as EditTarget
    })
    setExpandedCategories((current) => {
      if (!current.has(fromCategory)) {
        return current
      }

      const next = new Set(current)
      next.delete(fromCategory)
      next.add(toCategory)
      return next
    })
  }

  function handleCreateCustomCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Creating a new custom category is Plus. Renaming and deleting existing ones stay free.
    if (!isPlus) {
      openUpgrade()
      return
    }
    setCategoryError('')
    setCategoryStatus('')

    const validation = validateCategoryName({
      value: newCustomCategoryName,
      existingCategories: allCategories,
    })
    if (!validation.ok) {
      setCategoryError(validation.error)
      return
    }

    const nextCustomCategories = [...customCategories, validation.value]
    setCustomCategories(nextCustomCategories)
    setCategoryOrder((current) => reconcileCategoryOrder([...current, validation.value], nextCustomCategories))
    setExpandedCategories((current) => new Set([...current, validation.value]))
    setNewCustomCategoryName('')
    setCategoryStatus(`Category created: ${validation.value}.`)
  }

  function startRenamingCategory(category: BudgetCategory) {
    setRenamingCategory(category)
    setRenameCategoryDraft(category)
    setCategoryError('')
    setCategoryStatus('')
  }

  function cancelRenamingCategory() {
    setRenamingCategory(null)
    setRenameCategoryDraft('')
    setCategoryError('')
  }

  function handleRenameCustomCategory(category: BudgetCategory) {
    const validation = validateCategoryName({
      value: renameCategoryDraft,
      existingCategories: allCategories,
      excludeName: category,
    })
    if (!validation.ok) {
      setCategoryError(validation.error)
      return
    }

    const setupDraft = payPeriod ? null : loadRawSetupDraft(payPeriod)
    const result = replaceCategoryAcrossData(
      {
        bills,
        expenses,
        recurringTemplates,
        payPeriodHistory,
        categoryTargets,
        preferences,
        categoryOrder: resolvedCategoryOrder,
        customCategories,
        setupDraft,
      },
      category,
      validation.value,
    )

    const nextCustomCategories = result.customCategories.filter((value) => !isBuiltInCategory(value))
    const nextCategoryOrder = reconcileCategoryOrder(result.categoryOrder, nextCustomCategories)
    const nextPayPeriodHistory = updateTargetKeysAcrossHistorySnapshots(result.payPeriodHistory, category, validation.value)
    const nextCategoryTargets = renameCategoryTargetKey(categoryTargets, category, validation.value)

    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(result.bills)
    setExpenses(result.expenses)
    setRecurringTemplates(result.recurringTemplates)
    setPayPeriodHistory(nextPayPeriodHistory)
    setPreferences(result.preferences)
    setCustomCategories(nextCustomCategories)
    setCategoryOrder(nextCategoryOrder)
    setCategoryTargets(nextCategoryTargets)
    setMerchantRules((current) => renameRuleCategory(current, category, validation.value))
    if (result.setupDraft !== null) {
      saveSetupDraft(result.setupDraft)
    }
    syncCategoryInDrafts(category, validation.value)
    setRenamingCategory(null)
    setRenameCategoryDraft('')
    setCategoryError('')
    setCategoryStatus(`Category renamed to ${validation.value}.`)
  }

  function startDeletingCategory(category: BudgetCategory) {
    const fallbackReplacement = allCategories.find((value) => value !== category) ?? FALLBACK_CATEGORY
    setDeletingCategory(category)
    setDeleteReplacementCategory(fallbackReplacement)
    setCategoryError('')
    setCategoryStatus('')
  }

  function cancelDeletingCategory() {
    setDeletingCategory(null)
    setDeleteReplacementCategory(FALLBACK_CATEGORY)
    setCategoryError('')
  }

  function handleDeleteCustomCategory() {
    if (!deletingCategory) {
      return
    }
    const summary = deleteCategorySummary
    if (summary?.requiresReplacement && (!deleteReplacementCategory || deleteReplacementCategory === deletingCategory)) {
      setCategoryError('Choose a replacement category before deleting this one.')
      return
    }
    requestConfirmation({
      kind: 'category',
      title: `Delete category “${deletingCategory}”`,
      description: summary?.requiresReplacement
        ? `Delete ${deletingCategory} and reassign its current and historical references to ${deleteReplacementCategory}.`
        : `Delete ${deletingCategory} and remove its target records.`,
      details: [
        { label: 'Current references', value: summary?.currentReferenceCount ?? 0 },
        { label: 'Historical references', value: summary?.historicalReferenceCount ?? 0 },
        { label: 'Active targets removed', value: summary?.activeTargetCount ?? 0 },
        { label: 'History target records removed', value: summary?.historicalTargetSnapshotCount ?? 0 },
      ],
      confirmLabel: 'Delete category',
      execute: () => performDeleteCustomCategory(),
    })
  }

  function performDeleteCustomCategory() {
    if (!deletingCategory) {
      return
    }

    const summary = deleteCategorySummary
    const currentReferenceCount = summary?.currentReferenceCount ?? 0
    const historicalReferenceCount = summary?.historicalReferenceCount ?? 0
    const activeTargetCount = summary?.activeTargetCount ?? 0
    const historicalTargetSnapshotCount = summary?.historicalTargetSnapshotCount ?? 0
    const requiresReplacement = summary?.requiresReplacement ?? false

    if (requiresReplacement) {
      if (!deleteReplacementCategory || deleteReplacementCategory === deletingCategory) {
        setCategoryError('Choose a replacement category before deleting this one.')
        return
      }

      const setupDraft = payPeriod ? null : loadRawSetupDraft(payPeriod)
      const result = replaceCategoryAcrossData(
        {
          bills,
          expenses,
          recurringTemplates,
          payPeriodHistory,
          categoryTargets,
          preferences,
          categoryOrder: resolvedCategoryOrder,
          customCategories,
          setupDraft,
        },
        deletingCategory,
        deleteReplacementCategory,
      )

      const nextCustomCategories = removeCategoryFromCustomList(result.customCategories, deletingCategory)
      const nextCategoryOrder = reconcileCategoryOrder(
        result.categoryOrder.filter((category) => category !== deletingCategory),
        nextCustomCategories,
      )
      const nextPayPeriodHistory = removeTargetKeyAcrossHistorySnapshots(result.payPeriodHistory, deletingCategory)
      const nextCategoryTargets = removeCategoryTargetKey(categoryTargets, deletingCategory)

      setMerchantRules((current) => renameRuleCategory(current, deletingCategory, deleteReplacementCategory))
      setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
      setBills(result.bills)
      setExpenses(result.expenses)
      setRecurringTemplates(result.recurringTemplates)
      setPayPeriodHistory(nextPayPeriodHistory)
      setPreferences(result.preferences)
      setCustomCategories(nextCustomCategories)
      setCategoryOrder(nextCategoryOrder)
      setCategoryTargets(nextCategoryTargets)
      if (result.setupDraft !== null) {
        saveSetupDraft(result.setupDraft)
      }
      syncCategoryInDrafts(deletingCategory, deleteReplacementCategory)
      setExpandedCategories((current) => {
        const next = new Set(current)
        next.delete(deletingCategory)
        return next
      })
      setDeletingCategory(null)
      setDeleteReplacementCategory(FALLBACK_CATEGORY)
      setCategoryError('')
      setCategoryStatus(
        `Category deleted. Reassigned ${currentReferenceCount} current item(s) and ${historicalReferenceCount} historical item(s). Removed ${activeTargetCount} active target and ${historicalTargetSnapshotCount} historical target record${historicalTargetSnapshotCount === 1 ? '' : 's'}.`,
      )
      finishConfirmation()
      return
    }

    const nextCustomCategories = removeCategoryFromCustomList(customCategories, deletingCategory)
    const nextAllCategories = getAllCategories(nextCustomCategories)
    const nextPayPeriodHistory = removeTargetKeyAcrossHistorySnapshots(payPeriodHistory, deletingCategory)
    const nextCategoryTargets = removeCategoryTargetKey(categoryTargets, deletingCategory)
    setCustomCategories(nextCustomCategories)
    setCategoryOrder((current) => reconcileCategoryOrder(current.filter((category) => category !== deletingCategory), nextCustomCategories))
    setPayPeriodHistory(nextPayPeriodHistory)
    setCategoryTargets(nextCategoryTargets)
    syncCategoryInDrafts(deletingCategory, deleteReplacementCategory)
    setExpandedCategories((current) => {
      const next = new Set(current)
      next.delete(deletingCategory)
      return next.size > 0 ? next : new Set([nextAllCategories[0] ?? FALLBACK_CATEGORY])
    })
    setDeletingCategory(null)
    setDeleteReplacementCategory(FALLBACK_CATEGORY)
    setCategoryError('')
    setCategoryStatus(
      `Category deleted: ${deletingCategory}. Removed ${activeTargetCount} active target and ${historicalTargetSnapshotCount} historical target record${historicalTargetSnapshotCount === 1 ? '' : 's'}.`,
    )
    finishConfirmation()
  }

  function reloadLocalStateFromStorage() {
    const nextPayPeriod = loadActiveBudgetPeriod()
    const nextBills = loadBills()
    const nextExpenses = loadExpenses()
    const nextAccounts = loadAccounts()
    const nextMerchantRules = loadMerchantRules()
    const nextSubscriptions = loadSubscriptions()
    const nextGoals = loadGoals()
    const nextDebts = loadDebts()
    const nextRecurringTemplates = loadRecurringTemplates()
    const nextHistory = loadPayPeriodHistory()
    const nextCustomCategories = loadCustomCategories()
    const nextCategoryOrder = loadCategoryOrder(nextCustomCategories)
    const nextCategoryOrderMode = loadCategoryOrderMode()
    const nextCategoryTargets = loadCategoryTargets()
    const nextSortMode = loadSortMode()
    const nextPreferences = loadPreferences()

    setPayPeriod(nextPayPeriod)
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(nextBills)
    setExpenses(nextExpenses)
    setAccounts(nextAccounts)
    setRecurringTemplates(nextRecurringTemplates)
    setMerchantRules(nextMerchantRules)
    setSubscriptions(nextSubscriptions)
    setGoals(nextGoals)
    setDebts(nextDebts)
    setPayPeriodHistory(nextHistory)
    setPreferences(nextPreferences)
    setCustomCategories(nextCustomCategories)
    setCategoryOrder(nextCategoryOrder)
    setCategoryOrderMode(nextCategoryOrderMode)
    setCategoryTargets(nextCategoryTargets)
    setSortMode(nextSortMode)
    setExpandedCategories(new Set())
    resetDrafts(nextPreferences)
    setPayPeriodDraft(getDraftFromPeriod(nextPayPeriod, nextPreferences.defaultPayCadence))
    setActiveTab('overview')
    setIsStartNewPayPeriodOpen(false)
    setHistoryStartSnapshot(null)
    setSelectedHistoryId(null)
    setEditingItem(null)
    setCategoryStatus('')
    setCategoryError('')
    setNewCustomCategoryName('')
    setRenamingCategory(null)
    setRenameCategoryDraft('')
    setDeletingCategory(null)
    setDeleteReplacementCategory(FALLBACK_CATEGORY)
    setTargetEditingCategory(null)
    setTargetDraft('')
    clearCurrentPeriodSearchAndFilter()
  }

  function closeQuickAddExpense() {
    setExpenseError('')
    setExpenseSuccess('')
    setActiveOverlay(null)
    window.setTimeout(() => {
      overlayTriggerRef.current?.focus()
    }, 0)
  }

  function applyQuickAddRecentExpense(expense: Pick<QuickAddSuggestion, 'name' | 'amount' | 'category'>) {
    setExpenseError('')
    setExpenseSuccess('')
    setExpenseDraft({
      name: expense.name,
      amount: String(expense.amount),
      category: expense.category,
      date: getQuickAddDateValue(preferences, payPeriod),
    })
  }

  function applyQuickAddCategory(category: BudgetCategory) {
    setExpenseDraft((current) => ({
      ...current,
      category,
    }))
  }

  function handleQuickAddExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setExpenseError('')
    setExpenseSuccess('')

    if (!addExpenseFromDraft(expenseDraft)) {
      return
    }

    setExpenseDraft({
      name: '',
      amount: '',
      category: expenseDraft.category,
      date: getQuickAddDateValue(preferences, payPeriod),
    })
    setExpenseSuccess('Expense added.')
    window.setTimeout(() => quickAddNameInputRef.current?.focus(), 0)
  }

  function toggleBillPaid(id: string) {
    // Read the paid state from the bills on screen: a state updater runs later, so a flag set inside it
    // would still be false here and the message would say "Marked unpaid." after marking a bill paid.
    const target = bills.find((bill) => bill.id === id)
    if (!target) return
    // A bill with an estimated amount asks for the real amount first (LFT-057).
    if (needsRealAmount(target)) {
      setRealAmountBillId(id)
      return
    }
    const isPaid = !target.isPaid
    // Local calendar day, not UTC, so a bill paid late in the evening keeps today's date.
    const paidDate = isPaid ? formatIsoDate(new Date()) : null
    setBills((current) => current.map((bill) => (bill.id === id ? { ...bill, isPaid, paidDate } : bill)))
    setBillStatus(isPaid ? 'Marked paid.' : 'Marked unpaid.')
  }

  function confirmRealAmount(amount: number) {
    const target = bills.find((bill) => bill.id === realAmountBillId)
    setRealAmountBillId(null)
    if (!target) return
    const paidDate = formatIsoDate(new Date())
    setBills((current) =>
      current.map((bill) => (bill.id === target.id ? { ...bill, amount, isEstimate: undefined, isPaid: true, paidDate } : bill)),
    )
    if (target.templateId) {
      setRecurringTemplates((current) => current.map((item) => (item.id === target.templateId ? learnBillAmount(item, amount) : item)))
    }
    setBillStatus(`Marked paid: ${formatCurrency(amount)}.`)
  }

  // Repeating items that are added or edited count in the running pay period straight away (LFT-058).
  // Before, they only reached this pay period after "Apply repeating items", so a bill due this period was missing.
  function syncTemplatesIntoCurrentPeriod(templates: RecurringItemTemplate[], replaceUnpaid: boolean) {
    if (!payPeriod) return templates
    let nextBills = bills
    let nextExpenses = expenses
    const saved: RecurringItemTemplate[] = []
    const added: Array<{ name: string; dueDate: string }> = []
    for (const template of templates) {
      const synced = syncTemplateIntoPeriod({ template, period: payPeriod, bills: nextBills, expenses: nextExpenses, replaceUnpaid })
      nextBills = synced.bills
      nextExpenses = synced.expenses
      saved.push(synced.template)
      if (synced.addedBills[0]) added.push({ name: template.name, dueDate: synced.addedBills[0].dueDate })
    }
    if (nextBills !== bills || nextExpenses !== expenses) {
      // The item lists are rebuilt; an Undo from before (say, a deleted bill) must not bring back a second copy.
      setUndoAction(null)
      setBills(nextBills)
      setExpenses(nextExpenses)
    }

    if (replaceUnpaid) {
      if (added.length > 0) setBillPlanMessage(`Updated “${added[0].name}” in this pay period.`)
    } else if (added.length === 1) {
      setBillPlanMessage(`Added “${added[0].name}” to this pay period, due ${formatDateLabel(added[0].dueDate)}.`)
    } else if (added.length > 1) {
      setBillPlanMessage(`Added ${added.length} bills to this pay period.`)
    } else if (templates.length === 1) {
      setBillPlanMessage(`Saved “${templates[0].name}”. It is not due this pay period, so it will be added when it is.`)
    }
    return saved
  }

  function addRecurringTemplates(templates: RecurringItemTemplate[]) {
    const saved = syncTemplatesIntoCurrentPeriod(templates, false)
    setRecurringTemplates((current) => [...saved, ...current])
  }

  function addRecurringTemplate(template: RecurringItemTemplate) {
    addRecurringTemplates([template])
  }

  function updateRecurringTemplate(template: RecurringItemTemplate) {
    const [saved] = syncTemplatesIntoCurrentPeriod([template], true)
    setRecurringTemplates((current) => current.map((item) => (item.id === template.id ? saved : item)))
  }

  function offerUndo(message: string, undo: () => void) {
    setUndoAction({ key: Date.now(), message, undo, scope: payPeriod ? `${payPeriod.startDate}|${payPeriod.endDate}` : '' })
  }

  function deleteRecurringTemplate(template: RecurringItemTemplate) {
    const index = recurringTemplates.findIndex((item) => item.id === template.id)
    if (index === -1) return
    setRecurringTemplates((current) => current.filter((item) => item.id !== template.id))
    offerUndo(`Deleted “${template.name}” from Repeating items.`, () => {
      setRecurringTemplates((current) => reinsertAt(current, template, index))
    })
  }

  function archiveActivePayPeriod(onConfirmed?: () => void, skipEmptyConfirmation = false) {
    if (!payPeriod) {
      return true
    }

    const hasData = payPeriod.income > 0 || bills.length > 0 || expenses.length > 0
    if (!hasData && !skipEmptyConfirmation) {
      requestConfirmation({
        kind: 'empty-archive',
        title: 'Archive empty pay period',
        description: 'This pay period has no income, bills, or expenses. Confirm to save an empty snapshot before continuing.',
        details: [{ label: 'What happens next', value: 'The empty period is saved to History, then the requested new-period flow continues once.' }],
        confirmLabel: 'Archive empty pay period',
        execute: () => {
          if (archiveActivePayPeriod(onConfirmed, true)) {
            onConfirmed?.()
          }
          finishConfirmation()
        },
      })
      return false
    }

    const snapshot = createPayPeriodSnapshot(payPeriod, bills, expenses, categoryTargets, readSetAsideReserves(recurringTemplates), sumCharges(subscriptionCharges))
    if (!addPayPeriodSnapshot(snapshot)) {
      setPayPeriodError('Leftly could not save the current pay period to History. Your active pay period was not changed.')
      setIncomeSuccess('')
      return false
    }
    setPayPeriodHistory((current) => [snapshot, ...current])
    return true
  }

  function openStartNewPayPeriod(initialDraft?: typeof startNewPayPeriodInitialDraft) {
    setActiveTab('income')
    setStartNewPayPeriodInitialDraft(initialDraft ?? null)
    setIsStartNewPayPeriodOpen(true)
  }

  // Money left over the next pay period would start with, worked out exactly as starting it would.
  function estimateNextLeftOver(period: BudgetPeriod, options: { generateRecurring: boolean; carryoverBills: Bill[]; skipKeys: string[] }) {
    const next = buildNextPeriodItems({
      bills,
      expenses,
      templates: recurringTemplates,
      period,
      sourcePeriodKey: payPeriod ? getRecurringPeriodKey(payPeriod) : '',
      ...options,
    })
    const charges = subscriptionChargesInPeriod(subscriptions, period, [...next.bills, ...next.expenses])
    return calculatePayPeriodTotals(period, next.bills, next.expenses, readSetAsideReserves(next.templates), sumCharges(charges)).safeToSpend
  }

  function handleStartNewPayPeriod(
    period: BudgetPeriod,
    options: { generateRecurring: boolean; carryoverBills: Bill[]; carryCategoryTargets: boolean; skipKeys?: string[] },
    skipArchive = false,
  ) {
    if (!skipArchive && !archiveActivePayPeriod(() => handleStartNewPayPeriod(period, options, true))) {
      return false
    }

    const sourcePeriodKey = payPeriod ? getRecurringPeriodKey(payPeriod) : ''
    const next = buildNextPeriodItems({
      bills,
      expenses,
      templates: recurringTemplates,
      period,
      sourcePeriodKey,
      carryoverBills: options.carryoverBills,
      generateRecurring: options.generateRecurring,
      skipKeys: options.skipKeys,
    })
    const mergedBills = next.bills
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(mergedBills)
    setExpenses(next.expenses)
    setRecurringTemplates(next.templates)

    const carriedOverCount = mergedBills.filter((bill) => bill.carriedOverFromPayPeriodId === sourcePeriodKey).length

    setPayPeriod(period)
    setPayPeriodDraft(getDraftFromPeriod(period)) // keep the Paycheck form in step with the new period
    setCategoryTargets(options.carryCategoryTargets ? categoryTargets : {})
    setIsStartNewPayPeriodOpen(false)
    setStartNewPayPeriodInitialDraft(null)
    setIsCorrectingCurrentPeriodDates(false)
    setSelectedHistoryId(null)
    setEditingItem(null)
    setActiveTab('income')
    const successParts = ['New pay period started. The previous period was saved to History.']
    if (period.rolloverAmount && period.rolloverAmount > 0) {
      successParts.push(`Rollover applied: ${formatCurrency(period.rolloverAmount)}.`)
    }
    if (carriedOverCount > 0) {
      successParts.push(`Carried over ${carriedOverCount} unpaid bill${carriedOverCount === 1 ? '' : 's'}.`)
    }
    setIncomeSuccess(successParts.join(' '))
    return true
  }

  function handleStartFromHistory(result: {
    period: BudgetPeriod
    bills: Bill[]
    expenses: Expense[]
    categoryTargets: CategoryTargets
    copyManualExpenses: boolean
  },
  skipArchive = false) {
    if (!skipArchive && !archiveActivePayPeriod(() => handleStartFromHistory(result, true))) {
      return false
    }

    setRecurringTemplates(closeSetAsideReserves(recurringTemplates, bills, expenses))

    setPayPeriod(result.period)
    setPayPeriodDraft(getDraftFromPeriod(result.period))
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(result.bills)
    setExpenses(result.expenses)
    setCategoryTargets(result.categoryTargets)
    setHistoryStartSnapshot(null)
    setSelectedHistoryId(null)
    setIsStartNewPayPeriodOpen(false)
    setEditingItem(null)
    setActiveTab('overview')
    return true
  }

  function loadDemoData() {
    requestConfirmation({
      kind: 'demo',
      title: 'Load demo and replace local data',
      description: 'Current local data will be replaced with the existing Leftly demo dataset.',
      details: [
        { label: 'Demo includes', value: 'A sample pay period, bills, expenses, Repeating items, and example categories.' },
        { label: 'Before loading', value: 'Export a JSON backup first if you may want to restore your current data.' },
      ],
      confirmLabel: 'Load demo and replace local data',
      execute: () => performLoadDemoData(),
    })
  }

  function performLoadDemoData() {
    // Sample data is not worth backing up, so no reminder until the app is restarted.
    setIsBackupReminderDismissed(true)

    const today = new Date()
    const startDate = formatIsoDate(today)
    const endDate = formatIsoDate(addDays(today, 13))
    const nextPayPeriod: BudgetPeriod = {
      cadence: 'biweekly',
      income: 3200,
      startDate,
      endDate,
    }

    const rentTemplateId = crypto.randomUUID()
    const groceriesTemplateId = crypto.randomUUID()
    const gasTemplateId = crypto.randomUUID()
    const phoneTemplateId = crypto.randomUUID()

    const nextRecurringTemplates: RecurringItemTemplate[] = [
      {
        id: rentTemplateId,
        name: 'Rent',
        amount: 1200,
        category: 'Housing',
        kind: 'bill',
        planName: MAIN_BILL_PLAN,
        frequency: 'monthly',
        dueDay: 1,
        setAsideEnabled: true,
        setAsideAmount: 600,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: groceriesTemplateId,
        name: 'Groceries',
        amount: 200,
        category: 'Food',
        kind: 'planned-expense',
        planName: MAIN_BILL_PLAN,
        frequency: 'every-pay-period',
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: gasTemplateId,
        name: 'Gas',
        amount: 80,
        category: 'Transportation',
        kind: 'planned-expense',
        planName: MAIN_BILL_PLAN,
        frequency: 'every-pay-period',
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: phoneTemplateId,
        name: 'Phone',
        amount: 85,
        category: 'Utilities',
        kind: 'bill',
        planName: MAIN_BILL_PLAN,
        frequency: 'monthly',
        dueDay: 12,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ]

    const periodKey = getRecurringPeriodKey(nextPayPeriod)
    const nextBills: Bill[] = [
      {
        id: crypto.randomUUID(),
        name: 'Rent',
        amount: 1200,
        dueDate: startDate,
        isPaid: false,
        paidDate: null,
        category: 'Housing',
        source: 'recurring',
        templateId: rentTemplateId,
        generatedForPeriodId: periodKey,
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Phone',
        amount: 85,
        dueDate: endDate,
        isPaid: false,
        paidDate: null,
        category: 'Utilities',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Internet',
        amount: 75,
        dueDate: formatIsoDate(addDays(today, 4)),
        isPaid: true,
        paidDate: startDate,
        category: 'Utilities',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Car insurance',
        amount: 145,
        dueDate: formatIsoDate(addDays(today, 7)),
        isPaid: false,
        paidDate: null,
        category: 'Insurance',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Netflix',
        amount: 15.99,
        dueDate: formatIsoDate(addDays(today, 9)),
        isPaid: true,
        paidDate: formatIsoDate(addDays(today, 1)),
        category: 'Subscriptions',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Credit card payment',
        amount: 125,
        dueDate: formatIsoDate(addDays(today, 11)),
        isPaid: false,
        paidDate: null,
        category: 'Debt',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
    ]

    const nextExpenses: Expense[] = [
      {
        id: crypto.randomUUID(),
        name: 'Groceries',
        amount: 185,
        date: startDate,
        category: 'Food',
        isPlanned: true,
        source: 'recurring',
        templateId: groceriesTemplateId,
        generatedForPeriodId: periodKey,
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Gas',
        amount: 60,
        date: formatIsoDate(addDays(today, 2)),
        category: 'Transportation',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Lunch',
        amount: 18.5,
        date: formatIsoDate(addDays(today, 3)),
        category: 'Food',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Walmart',
        amount: 42.75,
        date: formatIsoDate(addDays(today, 5)),
        category: 'Personal',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Rent set-aside',
        amount: 600,
        date: startDate,
        category: 'Housing',
        isPlanned: true,
        source: 'recurring',
        setAsideForTemplateId: rentTemplateId,
        generatedForPeriodId: periodKey,
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Phone',
        amount: 85,
        date: endDate,
        category: 'Utilities',
        isPlanned: true,
        source: 'recurring',
        templateId: phoneTemplateId,
        generatedForPeriodId: periodKey,
        createdAt: new Date().toISOString(),
      },
      {
        id: crypto.randomUUID(),
        name: 'Gas reserve',
        amount: 80,
        date: startDate,
        category: 'Transportation',
        isPlanned: true,
        source: 'recurring',
        templateId: gasTemplateId,
        generatedForPeriodId: periodKey,
        createdAt: new Date().toISOString(),
      },
    ]

    const firstHistoryPeriod: BudgetPeriod = {
      cadence: 'biweekly',
      income: 3100,
      startDate: formatIsoDate(addDays(today, -28)),
      endDate: formatIsoDate(addDays(today, -15)),
    }

    const secondHistoryPeriod: BudgetPeriod = {
      cadence: 'biweekly',
      income: 3250,
      startDate: formatIsoDate(addDays(today, -14)),
      endDate: formatIsoDate(addDays(today, -1)),
    }

    const firstHistoryBills = [
      cloneBillForDemo({
        id: crypto.randomUUID(),
        name: 'Rent',
        amount: 1200,
        dueDate: firstHistoryPeriod.startDate,
        isPaid: true,
        paidDate: firstHistoryPeriod.startDate,
        category: 'Housing',
        source: 'recurring',
        templateId: rentTemplateId,
        generatedForPeriodId: getRecurringPeriodKey(firstHistoryPeriod),
        createdAt: new Date().toISOString(),
      }),
      cloneBillForDemo({
        id: crypto.randomUUID(),
        name: 'Phone',
        amount: 85,
        dueDate: firstHistoryPeriod.endDate,
        isPaid: false,
        paidDate: null,
        category: 'Utilities',
        source: 'manual',
        createdAt: new Date().toISOString(),
      }),
    ]

    const firstHistoryExpenses = [
      cloneExpenseForDemo({
        id: crypto.randomUUID(),
        name: 'Groceries',
        amount: 175,
        date: firstHistoryPeriod.startDate,
        category: 'Food',
        isPlanned: true,
        source: 'recurring',
        templateId: groceriesTemplateId,
        generatedForPeriodId: getRecurringPeriodKey(firstHistoryPeriod),
        createdAt: new Date().toISOString(),
      }),
      cloneExpenseForDemo({
        id: crypto.randomUUID(),
        name: 'Gas',
        amount: 54.2,
        date: formatIsoDate(addDays(today, -23)),
        category: 'Transportation',
        source: 'manual',
        createdAt: new Date().toISOString(),
      }),
    ]

    const secondHistoryBills = [
      cloneBillForDemo({
        id: crypto.randomUUID(),
        name: 'Rent',
        amount: 1200,
        dueDate: secondHistoryPeriod.startDate,
        isPaid: true,
        paidDate: secondHistoryPeriod.startDate,
        category: 'Housing',
        source: 'recurring',
        templateId: rentTemplateId,
        generatedForPeriodId: getRecurringPeriodKey(secondHistoryPeriod),
        createdAt: new Date().toISOString(),
      }),
      cloneBillForDemo({
        id: crypto.randomUUID(),
        name: 'Netflix',
        amount: 15.99,
        dueDate: secondHistoryPeriod.endDate,
        isPaid: true,
        paidDate: formatIsoDate(addDays(today, -8)),
        category: 'Subscriptions',
        source: 'manual',
        createdAt: new Date().toISOString(),
      }),
    ]

    const secondHistoryExpenses = [
      cloneExpenseForDemo({
        id: crypto.randomUUID(),
        name: 'Groceries',
        amount: 190,
        date: secondHistoryPeriod.startDate,
        category: 'Food',
        isPlanned: true,
        source: 'recurring',
        templateId: groceriesTemplateId,
        generatedForPeriodId: getRecurringPeriodKey(secondHistoryPeriod),
        createdAt: new Date().toISOString(),
      }),
      cloneExpenseForDemo({
        id: crypto.randomUUID(),
        name: 'Lunch',
        amount: 16.8,
        date: formatIsoDate(addDays(today, -10)),
        category: 'Food',
        source: 'manual',
        createdAt: new Date().toISOString(),
      }),
    ]

    const nextHistory = [
      buildDemoHistorySnapshot({
        label: formatHistoryPeriodLabel(secondHistoryPeriod.startDate, secondHistoryPeriod.endDate),
        period: secondHistoryPeriod,
        bills: secondHistoryBills,
        expenses: secondHistoryExpenses,
      }),
      buildDemoHistorySnapshot({
        label: formatHistoryPeriodLabel(firstHistoryPeriod.startDate, firstHistoryPeriod.endDate),
        period: firstHistoryPeriod,
        bills: firstHistoryBills,
        expenses: firstHistoryExpenses,
      }),
    ]

    setPayPeriod(nextPayPeriod)
    setPayPeriodDraft(getDraftFromPeriod(nextPayPeriod))
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills(nextBills)
    // Demo accounts, with demo spending split between checking and the card so Activity filters have something to show.
    const demoCheckingId = crypto.randomUUID()
    const demoCardId = crypto.randomUUID()
    setExpenses(nextExpenses.map((expense, index) => (expense.source === 'manual' ? { ...expense, accountId: index % 2 === 0 ? demoCheckingId : demoCardId } : expense)))
    setAccounts([
      { id: demoCheckingId, name: 'Everyday checking', kind: 'checking', balance: 1842.37, balanceUpdatedOn: localToday(), createdAt: new Date().toISOString() },
      { id: crypto.randomUUID(), name: 'Emergency savings', kind: 'savings', balance: 2500, balanceUpdatedOn: localToday(), createdAt: new Date().toISOString() },
      { id: demoCardId, name: 'Visa card', kind: 'credit', balance: 418.6, balanceUpdatedOn: localToday(), createdAt: new Date().toISOString() },
    ])
    setQuickAddAccountId(demoCheckingId)
    setRecurringTemplates(nextRecurringTemplates)
    setPayPeriodHistory(nextHistory)
    setCategoryTargets({})
    setPreferences({ ...DEFAULT_PREFERENCES })
    setCustomCategories([])
    setExpandedCategories(new Set())
    setSortMode('amount-desc')
    setCategoryOrderMode('total-desc')
    setCategoryOrder([...DEFAULT_CATEGORIES])
    setActiveTab('overview')
    setIncomeSuccess('Demo income loaded.')
    setBillSuccess('Demo bills loaded.')
    setExpenseSuccess('Demo expenses loaded.')
    setBillStatus('')
    setPayPeriodError('')
    setBillError('')
    setExpenseError('')
    setIsStartNewPayPeriodOpen(false)
    setHistoryStartSnapshot(null)
    setSelectedHistoryId(null)
    setEditingItem(null)
    clearCurrentPeriodSearchAndFilter()
    setDataMessage('Demo data loaded.')
    setDataError('')
    setIsSetupOpen(false)
    resetDrafts(DEFAULT_PREFERENCES)
    setPayPeriodDraft(getDraftFromPeriod(nextPayPeriod, DEFAULT_PREFERENCES.defaultPayCadence))
    finishConfirmation()
  }

  const subscriptionCandidates = useMemo(
    () => detectSubscriptionCandidates([...expenses, ...payPeriodHistory.flatMap((snapshot) => snapshot.expenses)], subscriptions),
    [expenses, payPeriodHistory, subscriptions],
  )

  function deleteDebt(debt: Debt) {
    const index = debts.findIndex((item) => item.id === debt.id)
    if (index === -1) return
    setDebts((current) => current.filter((item) => item.id !== debt.id))
    offerUndo(`Deleted debt “${debt.name}”.`, () => {
      setDebts((current) => reinsertAt(current, debt, index))
    })
  }

  function deleteGoal(goal: SavingsGoal) {
    const index = goals.findIndex((item) => item.id === goal.id)
    if (index === -1) return
    setGoals((current) => current.filter((item) => item.id !== goal.id))
    offerUndo(`Deleted goal “${goal.name}”.`, () => {
      setGoals((current) => reinsertAt(current, goal, index))
    })
  }

  function deleteSubscription(subscription: Subscription) {
    const index = subscriptions.findIndex((item) => item.id === subscription.id)
    if (index === -1) return
    setSubscriptions((current) => current.filter((item) => item.id !== subscription.id))
    offerUndo(`Deleted subscription “${subscription.name}”.`, () => {
      setSubscriptions((current) => reinsertAt(current, subscription, index))
    })
  }

  function deleteAccount(account: Account) {
    const index = accounts.findIndex((item) => item.id === account.id)
    if (index === -1) return
    setAccounts((current) => current.filter((item) => item.id !== account.id))
    offerUndo(`Deleted account “${account.name}”.`, () => {
      setAccounts((current) => reinsertAt(current, account, index))
    })
  }

  function deleteBill(id: string) {
    const index = bills.findIndex((item) => item.id === id)
    if (index === -1) return
    const bill = bills[index]
    setBills((current) => current.filter((item) => item.id !== id))
    offerUndo(`Deleted bill “${bill.name}”.`, () => {
      setBills((current) => reinsertAt(current, bill, index))
    })
  }

  function deleteExpense(id: string) {
    const index = expenses.findIndex((item) => item.id === id)
    if (index === -1) return
    const expense = expenses[index]
    const label = expense.setAsideForTemplateId ? 'set-aside' : expense.isPlanned ? 'planned expense' : 'expense'
    setExpenses((current) => current.filter((item) => item.id !== id))
    offerUndo(`Deleted ${label} “${expense.name}”.`, () => {
      setExpenses((current) => reinsertAt(current, expense, index))
    })
  }

  function startEditBill(bill: Bill) {
    setEditingItem({ kind: 'bill', item: bill })
  }

  const editingRepeatingTemplateId = editingItem
    ? editingItem.kind === 'bill'
      ? editingItem.item.source === 'recurring' ? editingItem.item.templateId : undefined
      : editingItem.item.setAsideForTemplateId ?? (editingItem.item.source === 'recurring' ? editingItem.item.templateId : undefined)
    : undefined
  const editingRepeatingTemplate = editingRepeatingTemplateId ? recurringTemplates.find((template) => template.id === editingRepeatingTemplateId) : undefined

  function editRepeatingItem(templateId: string) {
    setEditingItem(null)
    setRepeatingEditId(templateId)
    setActiveTab('recurring')
  }

  function startEditExpense(expense: Expense) {
    setEditingItem({ kind: 'expense', item: expense })
  }

  function saveEditedBill(updatedBill: Bill) {
    const before = bills.find((bill) => bill.id === updatedBill.id)
    // Typing the real amount into an estimated bill (power, water) settles it and teaches the next estimate.
    // Marking it paid from the edit form confirms the amount too, even when the estimate was right.
    const settled = Boolean(before?.isEstimate) && (updatedBill.amount !== before?.amount || (!before?.isPaid && updatedBill.isPaid))
    const nextBill = settled ? { ...updatedBill, isEstimate: undefined } : updatedBill
    setBills((current) => current.map((bill) => (bill.id === nextBill.id ? nextBill : bill)))
    if (settled && nextBill.templateId) {
      setRecurringTemplates((current) => current.map((item) => (item.id === nextBill.templateId ? learnBillAmount(item, nextBill.amount) : item)))
    }
  }

  function saveEditedExpense(updatedExpense: Expense) {
    setExpenses((current) => current.map((expense) => (expense.id === updatedExpense.id ? updatedExpense : expense)))
  }

  function deleteHistorySnapshot(id: string) {
    const snapshot = payPeriodHistory.find((item) => item.id === id)
    if (!snapshot) {
      return
    }
    requestConfirmation({
      kind: 'history',
      title: `Delete archived period “${snapshot.label}”`,
      description: 'This archived period will be permanently removed from this device. The active pay period and other snapshots will remain.',
      details: [
        { label: 'Date range', value: formatDateRangeLabel(snapshot.startDate, snapshot.endDate) },
        { label: 'Final Leftly', value: formatCurrency(snapshot.totals.leftover) },
      ],
      confirmLabel: 'Delete archived period',
      execute: () => {
        deletePayPeriodSnapshot(id)
        setPayPeriodHistory((current) => current.filter((item) => item.id !== id))
        const wasOpen = selectedHistoryId === id
        setSelectedHistoryId(wasOpen ? null : selectedHistoryId)
        finishConfirmation(wasOpen ? null : confirmationPreviousOverlayRef.current)
      },
    })
  }

  function handleReset() {
    requestConfirmation({
      kind: 'reset',
      title: 'Reset local data',
      description: 'This will clear Leftly data saved on this device. Export a JSON backup first if you may need to restore it.',
      details: [
        { label: 'Will be cleared', value: 'Active pay period, bills, expenses, set-asides, Repeating items, History, categories, targets, preferences, and setup draft' },
        { label: 'Separate backups', value: 'Exported JSON and optional cloud backups are not deleted.' },
      ],
      confirmLabel: 'Reset local data',
      execute: () => performReset(),
    })
  }

  function performReset() {
    clearAllAppData()
    setPreferences({ ...DEFAULT_PREFERENCES })
    setPayPeriod(null)
    setUndoAction(null) // the item lists are being replaced; an old Undo must not apply to them
    setBills([])
    setExpenses([])
    setAccounts([])
    setMerchantRules([])
    setSubscriptions([])
    setGoals([])
    setDebts([])
    setQuickAddAccountId('')
    setRecurringTemplates([])
    setPayPeriodHistory([])
    setCategoryTargets({})
    setCustomCategories([])
    setSortMode('amount-desc')
    setCategoryOrderMode('total-desc')
    setCategoryOrder([...DEFAULT_CATEGORIES])
    setExpandedCategories(new Set([DEFAULT_CATEGORIES[0]]))
    setActiveTab('overview')
    setIsSetupOpen(false)
    setIsStartNewPayPeriodOpen(false)
    setHistoryStartSnapshot(null)
    setSelectedHistoryId(null)
    setEditingItem(null)
    clearCurrentPeriodSearchAndFilter()
    setDataMessage('')
    setDataError('')
    setSetupSuccess('')
    resetDrafts(DEFAULT_PREFERENCES)
    finishConfirmation()
  }

  function toggleCategory(category: BudgetCategory) {
    setExpandedCategories((current) => {
      const next = new Set(current)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }
      return next
    })
  }

  function moveCategory(category: BudgetCategory, direction: -1 | 1) {
    setCategoryOrderMode('custom')
    setCategoryOrder((current) => {
      const next = [...current]
      const currentIndex = next.indexOf(category)
      if (currentIndex === -1) {
        return current
      }

      const targetIndex = currentIndex + direction
      if (targetIndex < 0 || targetIndex >= next.length) {
        return current
      }

      const [moved] = next.splice(currentIndex, 1)
      next.splice(targetIndex, 0, moved)
      return next
    })
  }

  function startEditingCategoryTarget(category: BudgetCategory) {
    // Setting or editing a target is Plus. Existing targets stay visible and counted; they can still be removed.
    if (!isPlus) {
      openUpgrade()
      return
    }
    setTargetEditingCategory(category)
    setTargetDraft(categoryTargets[category] !== undefined ? categoryTargets[category].toFixed(2) : '')
    setTargetError('')
    setTargetStatus('')
  }

  function cancelEditingCategoryTarget() {
    setTargetEditingCategory(null)
    setTargetDraft('')
    setTargetError('')
    setTargetStatus('')
  }

  function saveCategoryTarget(category: BudgetCategory) {
    if (!isPlus) {
      openUpgrade()
      return
    }
    const trimmed = targetDraft.trim()
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setTargetError('Target must be a nonnegative currency amount with up to two decimal places.')
      return
    }

    const amount = Number(trimmed)
    if (!Number.isFinite(amount) || amount < 0) {
      setTargetError('Target must be a valid nonnegative amount.')
      return
    }

    setCategoryTargets((current) => ({ ...current, [category]: Math.round(amount * 100) / 100 }))
    setTargetEditingCategory(null)
    setTargetDraft('')
    setTargetError('')
    setTargetStatus(`Target saved for ${category}.`)
  }

  function removeCategoryTarget(category: BudgetCategory) {
    setCategoryTargets((current) => {
      if (current[category] === undefined) {
        return current
      }

      const next = { ...current }
      delete next[category]
      return next
    })
    setTargetEditingCategory(null)
    setTargetDraft('')
    setTargetError('')
    setTargetStatus(`Target removed for ${category}.`)
  }

  function clearCurrentPeriodSearchAndFilter() {
    setCurrentPeriodSearch('')
    setCurrentPeriodFilter('all')
  }

  const hasAnyData =
    payPeriod !== null ||
    bills.length > 0 ||
    expenses.length > 0 ||
    recurringTemplates.length > 0 ||
    payPeriodHistory.length > 0 ||
    customCategories.length > 0 ||
    sortMode !== 'amount-desc' ||
    categoryOrderMode !== 'total-desc' ||
    Object.keys(categoryTargets).length > 0 ||
    resolvedCategoryOrder.length !== allCategories.length ||
    resolvedCategoryOrder.some((category, index) => category !== allCategories[index]) ||
    preferences.defaultPayCadence !== DEFAULT_PREFERENCES.defaultPayCadence ||
    preferences.defaultCategory !== DEFAULT_PREFERENCES.defaultCategory ||
    preferences.quickAddDateBehavior !== DEFAULT_PREFERENCES.quickAddDateBehavior
  const isTrueEmptyNewUserState = !hasAnyData
  const isFirstRun = isTrueEmptyNewUserState
  const quickAddOverlayId = 'leftly-quick-add-overlay'
  const moreOverlayId = 'leftly-more-overlay'

  const quickAddOverlayContent = payPeriod ? (
    <div className="grid gap-4">
      {quickAddSuggestions.length > 0 ? (
        <div className="leftly-panel-section">
          <div className="grid gap-1">
            <p className="leftly-panel-label">Repeat recent</p>
            <p className="leftly-panel-copy">Tap a recent manual expense from this or an earlier pay period to prefill the form.</p>
          </div>

          <div className="grid gap-2">
            {quickAddSuggestions.map((suggestion) => (
              <button
                key={suggestion.key}
                type="button"
                onClick={() => applyQuickAddRecentExpense(suggestion)}
                className="leftly-quick-action"
              >
                <span className="sr-only">Repeat {suggestion.name}. </span>
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold text-white">{suggestion.name}</span>
                  <span className="mt-1 block break-words text-xs leading-5 text-slate-400">
                    {suggestion.category} · {suggestion.source === 'current-period' ? 'This period' : 'Recent history'}
                    {suggestion.sourcePeriodLabel ? ` · ${suggestion.sourcePeriodLabel}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-white">{formatCurrency(suggestion.amount)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form className="grid gap-4 leftly-shell p-4 sm:p-5" onSubmit={handleQuickAddExpense}>
        <div className="leftly-panel-section">
          <div className="grid gap-1">
            <p className="leftly-panel-label">Add expense</p>
            <p className="leftly-panel-copy">Enter the name and amount.</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
            <span>
              {expenseDraft.category} · {expenseDraft.date === formatIsoDate(new Date()) ? 'Today' : expenseDraft.date ? formatCompactDateLabel(expenseDraft.date) : 'Choose date'}
            </span>
            <button
              type="button"
              className="button-secondary w-full sm:w-auto"
              aria-expanded={areQuickAddDetailsOpen}
              aria-controls="leftly-quick-add-details"
              onClick={() => setAreQuickAddDetailsOpen((current) => !current)}
            >
              {areQuickAddDetailsOpen ? 'Hide details' : 'Change details'}
            </button>
          </div>

          {accounts.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Paid with</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Paid with">
                {[...accounts.map((account) => ({ id: account.id, label: account.name })), { id: '', label: 'No account' }].map((option) => {
                  const selected = option.id === '' ? !accounts.some((account) => account.id === quickAddAccountId) : quickAddAccountId === option.id
                  return (
                    <button
                      key={option.id || 'none'}
                      type="button"
                      onClick={() => setQuickAddAccountId(option.id)}
                      aria-pressed={selected}
                      className={`leftly-chip-button ${selected ? 'leftly-chip-button-active' : ''}`}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name" required error={expenseError ? 'quick-expense-error' : undefined}>
              <input autoComplete="off"
                ref={quickAddNameInputRef}
                value={expenseDraft.name}
                onChange={(event) =>
                  setExpenseDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Groceries"
              />
            </Field>
            <Field label="Amount" required error={expenseError ? 'quick-expense-error' : undefined}>
              <input inputMode="decimal" autoComplete="off" enterKeyHint="done"
                type="number"
                min="0"
                step="0.01"
                value={expenseDraft.amount}
                onChange={(event) =>
                  setExpenseDraft((current) => ({
                    ...current,
                    amount: event.target.value,
                  }))
                }
                placeholder="48.25"
              />
            </Field>
          </div>

          {areQuickAddDetailsOpen ? (
            <div id="leftly-quick-add-details" className="grid gap-3 border-t border-slate-800/80 pt-3">
              {quickAddCategorySuggestions.length > 0 ? (
                <div className="grid gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Category shortcuts</p>
                  <div className="flex flex-wrap gap-2">
                    {quickAddCategorySuggestions.map((category) => (
                      <button key={category} type="button" onClick={() => applyQuickAddCategory(category)} aria-pressed={expenseDraft.category === category} className={`leftly-chip-button ${expenseDraft.category === category ? 'leftly-chip-button-active' : ''}`}>
                        {category}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Category">
                  <select value={expenseDraft.category} onChange={(event) => setExpenseDraft((current) => ({ ...current, category: event.target.value as BudgetCategory }))}>
                    {allCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                </Field>
                <Field label="Date">
                  <input type="date" value={expenseDraft.date} onChange={(event) => setExpenseDraft((current) => ({ ...current, date: event.target.value }))} />
                </Field>
              </div>
            </div>
          ) : null}
        </div>

        {expenseError ? <FormMessage id="quick-expense-error">{expenseError}</FormMessage> : null}
        {expenseSuccess ? (
          <div className="leftly-success-inline" role="status">
            {expenseSuccess}
          </div>
        ) : null}

        <div className="leftly-action-grid">
          <button type="button" onClick={closeQuickAddExpense} className="button-secondary w-full sm:w-auto">
            Back
          </button>
          <button type="submit" className="button-primary w-full sm:w-auto">
            Add expense
          </button>
        </div>
      </form>
    </div>
  ) : (
    <div className="grid gap-4">
      <EmptyState
        title="Start a pay period first"
        text="Run setup first, or set your paycheck and pay period, so Leftly knows where this spending belongs."
      />
      <div className="leftly-action-grid">
        <button type="button" onClick={() => setActiveTab('income')} className="button-primary w-full sm:w-auto">
          Go to Paycheck
        </button>
      </div>
    </div>
  )

  const quickBillOverlayContent = (
    <form className="grid gap-4 leftly-shell p-4 sm:p-5" onSubmit={handleQuickAddBill}>
      <div className="leftly-form-grid">
        <div className="leftly-form-grid-full">
          <Field label="Name" required error={billError ? 'quick-bill-error' : undefined}>
            <input autoComplete="off" ref={quickBillNameInputRef} value={billDraft.name} onChange={(event) => setBillDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Car repair" />
          </Field>
        </div>
        <Field label="Amount" required error={billError ? 'quick-bill-error' : undefined}>
          <input autoComplete="off" enterKeyHint="done" type="number" min="0" step="0.01" inputMode="decimal" value={billDraft.amount} onChange={(event) => setBillDraft((current) => ({ ...current, amount: event.target.value }))} placeholder="120" />
        </Field>
        <Field label="Due date">
          <input type="date" value={billDraft.dueDate} onChange={(event) => setBillDraft((current) => ({ ...current, dueDate: event.target.value }))} />
        </Field>
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
          <span>Category: {billDraft.category}</span>
          <button type="button" className="button-secondary w-full sm:w-auto" aria-expanded={isQuickBillCategoryOpen} aria-controls="leftly-quick-bill-category" onClick={() => setIsQuickBillCategoryOpen((current) => !current)}>
            {isQuickBillCategoryOpen ? 'Hide category' : 'Change category'}
          </button>
        </div>
        {isQuickBillCategoryOpen ? (
          <div id="leftly-quick-bill-category">
            <Field label="Category">
              <select value={billDraft.category} onChange={(event) => setBillDraft((current) => ({ ...current, category: event.target.value as BudgetCategory }))}>
                {allCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </Field>
          </div>
        ) : null}
      </div>

      {billError ? <FormMessage id="quick-bill-error">{billError}</FormMessage> : null}
      <div className="leftly-action-grid">
        <button type="button" onClick={closeQuickAddBill} className="button-secondary w-full sm:w-auto">Cancel</button>
        <button type="submit" className="button-primary w-full sm:w-auto">Save</button>
      </div>
    </form>
  )

  // The More menu keeps six everyday screens up front. Everything else is one tap away inside
  // "Plans extras" or "More tools", so nothing is lost. Internal keys are unchanged.
  const morePlansExtrasKeys: MoreMenuKey[] = ['upcoming', 'subscriptions', 'categories']
  const moreToolsKeys: MoreMenuKey[] = ['accounts', 'goals', 'debt', 'trends', 'import']
  // Plus screens stay visible when locked: the row shows a Plus badge and opens the locked card.
  const plusMoreKeys: readonly string[] = ['debt', 'trends', 'import']
  const moreSubmenuInfo = {
    plans: { label: 'Plans extras', helper: 'Upcoming, subscriptions and categories.', keys: morePlansExtrasKeys },
    tools: { label: 'More tools', helper: 'Accounts, savings goals, debt payoff, trends and import.', keys: moreToolsKeys },
  } as const
  const moreMenuCardClass = 'leftly-more-menu-card'
  const renderMoreItem = (item: { label: string; helper: string }, key: string, onClick: () => void, isFirst = false, submenuKey?: 'plans' | 'tools') => (
    <button
      key={key}
      ref={(element) => {
        if (isFirst) moreFirstItemRef.current = element
        if (submenuKey) moreSubmenuTriggerRefs.current[submenuKey] = element
      }}
      type="button"
      onClick={onClick}
      className={moreMenuCardClass}
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-base font-semibold tracking-[-0.02em] text-white">
          {item.label}
          {!isPlus && plusMoreKeys.includes(key) ? <PlusBadge /> : null}
        </p>
        <p className="mt-1 text-sm leading-6 text-slate-400">{item.helper}</p>
      </div>
      <span className="mt-0.5 shrink-0 text-slate-500">›</span>
    </button>
  )
  const moreItemFor = (key: MoreMenuKey) => moreMenuItems.find((item) => item.key === key)
  const moreOverlayContent = moreSubmenu ? (
    <div className="grid gap-4">
      <button
        type="button"
        ref={moreFirstItemRef}
        onClick={() => setMoreSubmenu(null)}
        className="button-secondary w-full justify-self-start sm:w-auto"
      >
        ‹ Back to More
      </button>
      <section aria-label={moreSubmenuInfo[moreSubmenu].label}>
        <h3 className="mb-2 px-1 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-slate-400">{moreSubmenuInfo[moreSubmenu].label}</h3>
        <div className="grid gap-3">
          {moreSubmenuInfo[moreSubmenu].keys.map((key) => {
            const item = moreItemFor(key)
            return item ? renderMoreItem(item, key, () => openMoreScreen(key)) : null
          })}
        </div>
      </section>
    </div>
  ) : (
    <div className="grid gap-5">
      <section aria-label="Everyday">
        <div className="grid gap-3">
          {renderMoreItem(moreItemFor('income')!, 'income', () => openMoreScreen('income'), true)}
          {renderMoreItem(moreItemFor('recurring')!, 'recurring', () => openMoreScreen('recurring'))}
          {renderMoreItem(moreItemFor('history')!, 'history', () => openMoreScreen('history'))}
          {renderMoreItem(moreSubmenuInfo.plans, 'plans-extras', () => setMoreSubmenu('plans'), false, 'plans')}
          {renderMoreItem(moreItemFor('data')!, 'data', () => openMoreScreen('data'))}
          {renderMoreItem(moreItemFor('help')!, 'help', () => openMoreScreen('help'))}
        </div>
      </section>
      <section aria-label="More tools">
        <div className="grid gap-3">
          {renderMoreItem(moreSubmenuInfo.tools, 'more-tools', () => setMoreSubmenu('tools'), false, 'tools')}
        </div>
      </section>
    </div>
  )

  return (
    <main className="leftly-page">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(45,212,160,0.17),_transparent_42%),radial-gradient(circle_at_bottom_right,_rgba(20,184,166,0.10),_transparent_32%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-slate-950/80 to-transparent" />

      <div
        ref={mainContentRef}
        className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-3 py-2.5 pb-32 sm:px-6 sm:py-4 sm:pb-6 lg:px-8 lg:py-5"
      >
        <header className="px-1 pb-2 pt-1 sm:px-1 sm:pb-3 sm:pt-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.95rem] font-semibold tracking-[-0.02em] text-white sm:text-base">Leftly</p>
              <span className="leftly-chip leftly-chip-muted px-2 py-0.5 text-[9px] tracking-[0.18em]">{getStorageChipLabel(cloudConfig)}</span>
            </div>
          </header>

        <div className="mx-auto w-full max-w-5xl">
          <SaveFailureBanner onOpenBackup={() => setActiveTab('data')} />
        </div>

        <nav aria-label="Main" className="mx-auto mt-4 hidden w-full max-w-5xl items-center justify-between gap-3 sm:mt-5 md:flex">
          <div className="flex flex-wrap gap-2">
            {tabLabels.map((tab) => (
              <TabButton
                key={tab.key}
                label={tab.label}
                active={activeBottomNavTab === tab.key}
                onClick={() => {
                  if (tab.key === 'more') {
                    openMoreMenu()
                    return
                  }
                  if (tab.key !== 'quick-add') setActiveTab(tab.key)
                }}
              />
            ))}
          </div>
          <button type="button" onClick={openQuickAddExpense} disabled={!payPeriod} className="button-primary shrink-0 disabled:cursor-not-allowed disabled:opacity-50">
            + Add expense
          </button>
        </nav>

        <section className={`mx-auto w-full max-w-5xl ${isFirstRun ? 'mt-2 sm:mt-3' : 'mt-4 sm:mt-5'}`}>
          <div className={`leftly-screen-stage leftly-screen-stage-${screenTransitionPhase}`}>
          {activeTab === 'overview' ? (
            <SectionShell
              title="Overview"
              description="Your paycheck at a glance: money in, money out, money left over."
              compact
              bare
            >
              {setupSuccess ? (
                <div className="leftly-banner-success mb-4">
                  {setupSuccess}
                </div>
              ) : null}

              {isFirstRun ? (
                isSetupOpen ? (
                  <SetupFlowPanel
                    defaultPayCadence={preferences.defaultPayCadence}
                    categories={allCategories}
                    activeBudgetPeriod={payPeriod}
                    onClose={() => setIsSetupOpen(false)}
                    onClearDraft={(clearDraft) =>
                      requestConfirmation({
                        kind: 'setup-draft',
                        title: 'Restart setup draft',
                        description: 'Only the saved setup draft will be cleared. Your active pay period and saved budget data will not change.',
                        details: [{ label: 'Data affected', value: 'Saved setup draft only' }],
                        confirmLabel: 'Restart setup draft',
                        execute: () => {
                          clearDraft()
                          finishConfirmation()
                        },
                      })
                    }
                    onFinish={handleFinishSetup}
                  />
                ) : (
                  <LandingScreen
                    onStartBudgetingLocally={openSetup}
                    onRestoreFromBackup={() => landingBackupInputRef.current?.click()}
                    onOpenCloudBackup={
                      cloudConfig.enabled && cloudConfig.mode === 'ready'
                        ? () => setActiveTab('data')
                        : undefined
                    }
                    showCloudBackupAction={cloudConfig.enabled && cloudConfig.mode === 'ready'}
                    isNative={isNativePlatform()}
                  />
                )
              ) : hasAnyData ? (
                <div className="leftly-overview-dashboard">
                  {!isBackupReminderDismissed &&
                  shouldShowBackupReminder({
                    hasData: hasAnyData,
                    lastBackupAt: loadDataSafetyMeta()?.lastJsonExportInitiatedAt,
                    snoozedUntil: loadBackupReminderSnooze(),
                  }) ? (
                    <div className="lg:col-span-2">
                      <BackupReminderCard
                        lastBackupLabel={describeLastBackup(loadDataSafetyMeta()?.lastJsonExportInitiatedAt)}
                        onSave={() => void saveBackupFromReminder()}
                        onLater={snoozeBackupReminderFromOverview}
                      />
                    </div>
                  ) : null}
                  <div className="lg:col-span-2">
                    <FinancialPulseHero
                      payPeriod={payPeriod}
                      totals={totals}
                      formatCurrency={formatCurrency}
                    />
                  </div>

                  {payPeriod ? (
                    <div className="lg:col-span-2">
                      <PaycheckSheet
                        moneyIn={totals.income}
                        moneyLeftOver={totals.safeToSpend}
                        lines={moneyOutLines}
                        formatCurrency={formatCurrency}
                        formatDate={formatCompactDateLabel}
                        onOpenMoneyOut={() => openMoneyOut('all')}
                      />
                    </div>
                  ) : null}

                  <div className="lg:col-span-2">
                    {billStatus ? <div className="mb-3"><SuccessMessage>{billStatus}</SuccessMessage></div> : null}
                    <div className="grid grid-cols-2 gap-2.5">
                      <OverviewActionCard
                        eyebrow="Spend"
                        title="Add expense"
                        helper="Quick add"
                        icon={icons.plusCircle}
                        onClick={openQuickAddExpense}
                        disabled={!payPeriod}
                        tone="accent"
                      />
                      <OverviewActionCard
                        eyebrow="Bill"
                        title="One-time bill"
                        helper="Due once"
                        icon={icons.receipt}
                        onClick={openQuickAddBill}
                        disabled={!payPeriod}
                      />
                      {payPeriod ? (
                        <div className="col-span-2">
                          <OverviewActionCard
                            eyebrow="Paycheck"
                            title="Start next paycheck"
                            helper={`This one ends ${formatDateLabel(payPeriod.endDate)}`}
                            icon={icons.calendar}
                            onClick={openStartNewPayPeriod}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <div className="leftly-overview-section">
                      <OverviewSectionHeader
                        title="Coming up"
                        description={
                          payPeriod && dueSoonBills.length > 0
                            ? `${dueSoonBills.length} ${dueSoonBills.length === 1 ? 'bill' : 'bills'} due · ${formatCurrency(dueSoonBills.reduce((sum, item) => sum + item.bill.amount, 0))} · next 7 days`
                            : 'The next 7 days'
                        }
                        aside={
                          payPeriod ? (
                            <button type="button" onClick={() => setActiveTab('upcoming')} className="leftly-hit-text text-sm font-semibold text-cyan-300">
                              See all<span aria-hidden="true"> ›</span><span className="sr-only"> upcoming</span>
                            </button>
                          ) : undefined
                        }
                      />

                      {payPeriod ? (
                        dueSoonBills.length > 0 ? (
                          <>
                            <div className="mt-3 grid gap-2">
                              {dueSoonBills.slice(0, 3).map(({ bill, status, statusTone, dueDateLabel }) => (
                                <OverviewListRow
                                  key={bill.id}
                                  icon={<CategoryIcon category={bill.category} />}
                                  title={bill.name}
                                  badges={
                                    <>
                                      {bill.carriedOverFromPayPeriodId ? <Badge muted>Carried over</Badge> : null}
                                      {bill.isEstimate ? <Badge muted>Estimate</Badge> : null}
                                      <DueSoonStatusBadge status={status} tone={statusTone} />
                                    </>
                                  }
                                  meta={
                                    <>
                                      {bill.category} · due {dueDateLabel}
                                    </>
                                  }
                                  amount={formatCurrency(bill.amount)}
                                  actions={
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => toggleBillPaid(bill.id)}
                                        className="leftly-overview-inline-button"
                                      >
                                        Mark paid
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => startEditBill(bill)}
                                        className="leftly-overview-inline-button"
                                      >
                                        Edit
                                      </button>
                                    </>
                                  }
                                />
                              ))}
                            </div>

                          </>
                        ) : overviewUpcomingExtras.length === 0 ? (
                          <p className="mt-3 text-sm text-emerald-100">Nothing due in the next 7 days.</p>
                        ) : null
                      ) : (
                        <EmptyState title="No active pay period" text="Start a pay period to see what bills are coming up next." compact />
                      )}
                      {/* Renewals and goal dates do not need a pay period, so they show either way. */}
                      {overviewUpcomingExtras.length > 0 ? (
                        <div className="mt-3">
                          <UpcomingList items={overviewUpcomingExtras.slice(0, 4)} formatCurrency={formatCurrency} />
                        </div>
                      ) : null}
                    </div>
                  </div>

                </div>
              ) : (
                  <EmptyState
                    title="No budget data yet"
                    text="Start setup to set income and your pay period, then add regular bills in Repeating items and log spending with Quick Add."
                  />
              )}
            </SectionShell>
          ) : null}

          {activeTab === 'income' ? (
            <SectionShell title="Paycheck" description="Keep today’s pay period clear, then start the next paycheck when it arrives." allowStickyFooter>
              <MoreBackBar onBack={openMoreMenu} />

              {isStartNewPayPeriodOpen ? (
                <StartNewPayPeriodPanel
                  currentPayPeriod={payPeriod}
                  currentReview={currentPayPeriodReview}
                  templates={recurringTemplates}
                  subscriptions={subscriptions}
                  estimateLeftOver={estimateNextLeftOver}
                  categoryTargetCount={Object.keys(categoryTargets).length}
                  isOpen={isStartNewPayPeriodOpen}
                  defaultPayCadence={preferences.defaultPayCadence}
                  initialDraft={startNewPayPeriodInitialDraft ?? undefined}
                  onClose={() => {
                    setIsStartNewPayPeriodOpen(false)
                    setStartNewPayPeriodInitialDraft(null)
                  }}
                  onSubmit={handleStartNewPayPeriod}
                />
              ) : null}

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
                <form className="order-2 grid gap-4 leftly-shell p-4 sm:p-5 xl:order-1" onSubmit={handleSavePayPeriod}>
                  <div className="leftly-panel-section">
                    <div className="grid gap-1">
                      <p className="leftly-panel-label">{payPeriod ? 'Current pay period' : 'First pay period'}</p>
                      <p className="leftly-panel-copy">
                        {payPeriod ? 'This is the period Leftly is tracking now. Income can be edited; cadence and dates stay locked unless you deliberately correct a mistake.' : 'Create your first pay period so Leftly knows which paycheck to track.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Cadence">
                        <select disabled={Boolean(payPeriod)} value={payPeriodDraft.cadence} onChange={(event) => setPayPeriodDraft((current) => ({ ...current, cadence: event.target.value as PayCadence }))}>
                          {cadenceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      </Field>
                      <Field label="Income amount">
                        <input inputMode="decimal" autoComplete="off" enterKeyHint="done" type="number" min="0" step="0.01" value={payPeriodDraft.income} onChange={(event) => setPayPeriodDraft((current) => ({ ...current, income: event.target.value }))} placeholder="3200" />
                      </Field>
                      <Field label="Start date">
                        <input disabled={Boolean(payPeriod) && !isCorrectingCurrentPeriodDates} type="date" value={payPeriodDraft.startDate} onChange={(event) => setPayPeriodDraft((current) => ({ ...current, startDate: event.target.value }))} />
                      </Field>
                      <Field label="End date">
                        <input disabled={Boolean(payPeriod) && !isCorrectingCurrentPeriodDates} type="date" value={payPeriodDraft.endDate} onChange={(event) => setPayPeriodDraft((current) => ({ ...current, endDate: event.target.value }))} />
                      </Field>
                    </div>
                  </div>

                  {payPeriod && !isCorrectingCurrentPeriodDates ? (
                    <div className="leftly-shell-soft grid gap-3 p-4">
                      <div><p className="leftly-panel-label">Need to fix a mistake?</p><p className="mt-1 text-sm leading-6 text-slate-400">Correct the current period in place. This does not create a History snapshot.</p></div>
                      <button type="button" onClick={() => { setIsCorrectingCurrentPeriodDates(true); setPayPeriodError('') }} className="button-secondary w-full sm:w-auto sm:justify-self-start">Correct current period dates</button>
                    </div>
                  ) : null}

                  {payPeriod && isCorrectingCurrentPeriodDates ? (
                    <div className="leftly-banner-warning grid gap-3">
                      <p>This edits the current period in place. It does not create a History snapshot and should only be used to correct a mistake.</p>
                      <button type="button" onClick={() => { setIsCorrectingCurrentPeriodDates(false); setPayPeriodDraft(getDraftFromPeriod(payPeriod)); setPayPeriodError('') }} className="button-secondary w-full sm:w-auto sm:justify-self-start">Cancel date correction</button>
                    </div>
                  ) : null}

                  {payPeriodError ? <FormMessage>{payPeriodError}</FormMessage> : null}
                  {incomeSuccess ? <SuccessMessage>{incomeSuccess}</SuccessMessage> : null}
                  <div className="leftly-sheet-footer"><div className="leftly-action-grid"><button type="submit" className={`${payPeriod ? 'button-secondary' : 'button-primary'} w-full sm:w-auto`}>{payPeriod ? (isCorrectingCurrentPeriodDates ? 'Apply date correction' : 'Update current period') : 'Create your first pay period'}</button></div></div>
                </form>

                {payPeriod ? (
                  <section className="order-1 leftly-shell leftly-shell-accent flex flex-col p-4 sm:p-5 xl:order-2">
                    <div className="grid gap-1"><p className="leftly-panel-label">Next pay period</p><h3 className="text-xl font-semibold text-white">Ready for the next paycheck?</h3><p className="leftly-panel-copy">Starting the next period saves the current period to History. The wizard handles rollover, unpaid-bill carryover, Repeating items generation, and category-target carryover.</p></div>
                    <div className="mt-5 flex-1" />
                    <button type="button" onClick={() => openStartNewPayPeriod(payPeriod ? { ...payPeriodDraft, income: String(payPeriod.baseIncome ?? payPeriodDraft.income), ...suggestNextPeriodDates(payPeriod) } : payPeriodDraft)} className="button-primary w-full">Start next pay period</button>
                    <p className="mt-2 text-xs leading-5 text-slate-400">This is the primary action for moving to a new pay period. It creates exactly one History snapshot before rollover.</p>
                  </section>
                ) : null}
              </div>
            </SectionShell>
          ) : null}

          {activeTab === 'activity' ? (
            <SectionShell title="Money Out" description="Every bill, expense and subscription coming out of this paycheck. Tick a bill when you pay it.">
              <MoneyOutSection
                lines={moneyOutLines}
                accounts={accounts}
                filter={moneyOutFilter}
                onFilterChange={setMoneyOutFilter}
                hasPayPeriod={Boolean(payPeriod)}
                status={billStatus}
                formatCurrency={formatCurrency}
                formatDate={formatCompactDateLabel}
                onEditBill={startEditBill}
                onEditExpense={startEditExpense}
                onToggleBillPaid={toggleBillPaid}
                onOpenSubscriptions={() => setActiveTab('subscriptions')}
                onAddExpense={openQuickAddExpense}
                onAddBill={openQuickAddBill}
                onAddRepeatingBill={() => {
                  setRepeatingAddRequest((current) => current + 1)
                  setActiveTab('recurring')
                }}
                onAddSubscription={() => {
                  setSubscriptionAddRequest((current) => current + 1)
                  setActiveTab('subscriptions')
                }}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'plans' ? (
            <SectionShell title="Plans" description="Look ahead at your paycheck, bills and spending.">
              <PlansSection
                forecast={forecast}
                horizon={planningHorizon}
                insights={smartInsights}
                hasLockedInsights={hasLockedInsights}
                formatCurrency={formatCurrency}
                onOpenForecast={openForecast}
                onOpenHorizon={openPlanningHorizon}
                onInsightAction={handleInsightAction}
                goalSummary={summarizeGoals(goals)}
                onOpenGoals={() => setActiveTab('goals')}
                onOpenCashFlow={() => setActiveTab('cashflow')}
                debtSummary={summarizeDebts(debts)}
                onOpenDebt={() => setActiveTab('debt')}
              />
              {!isFirstRun && hasAnyData ? (
                <div className="mt-4 grid gap-3" aria-label="This paycheck in detail" role="group">
                  <p className="leftly-section-label">This paycheck in detail</p>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="plans-paycheck-details">
                <SpendingBreakdownCard
                  slices={spendingBreakdown.slices}
                  total={spendingBreakdown.total}
                  formatCurrency={formatCurrency}
                  onView={() => setActiveTab('categories')}
                />

                <BillPaymentProgress summary={billPaymentSummary} formatCurrency={formatCurrency} />

                {categoryTargetProgress.length > 0 ? (
                  <section className="leftly-overview-section leftly-overview-section-quiet">
                    <OverviewSectionHeader title="Category targets" description="This pay period" />
                    <p className="mt-3 text-sm leading-6 text-slate-300">
                      {categoryTargetProgress.filter((item) => item.status === 'On track').length} on track · {categoryTargetProgress.filter((item) => item.status === 'Getting close' || item.status === 'At target').length} close · {categoryTargetProgress.filter((item) => item.status === 'Over target').length} over
                    </p>
                    <button type="button" onClick={() => setActiveTab('categories')} className="mt-3 button-secondary w-full sm:w-auto">View targets</button>
                  </section>
                ) : null}

                <section className="leftly-overview-section leftly-overview-section-quiet">
                  <OverviewSectionHeader
                    title="Recent activity"
                    description="Latest bills and expenses"
                    aside={<button type="button" onClick={() => setActiveTab('activity')} className="leftly-hit-text text-sm font-semibold text-cyan-300">View all<span aria-hidden="true"> ›</span><span className="sr-only"> transactions</span></button>}
                  />
                  {recentActivity.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {recentActivity.map((activity) => {
                        if (activity.kind === 'bill') {
                          const bill = activity.item
                          return (
                            <OverviewListRow
                              key={`bill:${bill.id}`}
                              icon={<CategoryIcon category={bill.category} />}
                              title={bill.name}
                              badges={<><Badge muted>{bill.isPaid ? 'Paid' : 'Unpaid'}</Badge>{isCarriedOverBill(bill) ? <Badge muted>Carried over</Badge> : null}{bill.isEstimate ? <Badge muted>Estimate</Badge> : null}</>}
                              meta={`Bill · ${bill.category} · due ${formatDateLabel(bill.dueDate)}`}
                              amount={formatCurrency(bill.amount)}
                              actions={<><button type="button" onClick={() => toggleBillPaid(bill.id)} className="leftly-overview-inline-button">{bill.isPaid ? 'Mark unpaid' : 'Mark paid'}</button><button type="button" onClick={() => startEditBill(bill)} className="leftly-overview-inline-button">Edit</button></>}
                            />
                          )
                        }

                        const expense = activity.item
                        return (
                          <OverviewListRow
                            key={`expense:${expense.id}`}
                            icon={<CategoryIcon category={expense.category} />}
                            title={expense.name}
                            badges={expense.setAsideForTemplateId ? <Badge muted>Set-aside</Badge> : undefined}
                            meta={`Expense · ${expense.category} · ${formatDateLabel(expense.date)}`}
                            amount={formatCurrency(expense.amount)}
                            actions={<button type="button" onClick={() => startEditExpense(expense)} className="leftly-overview-inline-button">Edit</button>}
                          />
                        )
                      })}
                    </div>
                  ) : <p className="mt-3 text-sm text-slate-400">Activity will appear after you add a bill or expense.</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => openMoneyOut('bills')} className="button-secondary w-full sm:w-auto">Review bills</button>
                  </div>
                </section>

                <section className="leftly-overview-section leftly-overview-section-quiet">
                  <OverviewSectionHeader title="Repeating items" description={upcomingRecurringBills.length > 0 ? `${upcomingRecurringBills.length} upcoming ${upcomingRecurringBills.length === 1 ? 'item' : 'items'}` : 'Nothing waiting'} />
                  {upcomingRecurringBills[0] ? <p className="mt-2 text-sm text-slate-400">Next: {upcomingRecurringBills[0].name} · {formatCurrency(upcomingRecurringBills[0].amount)} · {formatPlanSchedule(upcomingRecurringBills[0])}</p> : null}
                  <button type="button" onClick={payPeriod && hasActiveBillPlanItems ? openBillPlanApply : () => setActiveTab('recurring')} className="mt-3 button-secondary w-full sm:w-auto">Review repeating items</button>
                </section>

                {payPeriod ? (
                  <div className="lg:col-span-2">
                    <button type="button" className="button-secondary w-full sm:w-auto" aria-expanded={isOverviewCalendarOpen} aria-controls="overview-budget-details" onClick={() => setIsOverviewCalendarOpen((current) => !current)}>{isOverviewCalendarOpen ? 'Hide budget details' : 'View budget details'}</button>
                    {isOverviewCalendarOpen ? (
                      <div id="overview-budget-details" className="mt-3 grid gap-3">
                        <PaycheckAllocation totals={totals} formatCurrency={formatCurrency} />
                        <PlusCompactGate feature="calendar" title="Calendar view" description="See your bills and spending day by day across this pay period.">
                          <PayPeriodCalendar key={`${payPeriod.startDate}:${payPeriod.endDate}`} payPeriod={payPeriod} bills={bills} expenses={expenses} recurringTemplates={recurringTemplates} onEditBill={startEditBill} onEditExpense={startEditExpense} />
                        </PlusCompactGate>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
                </div>
              ) : null}
            </SectionShell>
          ) : null}

          {activeTab === 'cashflow' ? (
            <SectionShell title="4-week cash flow" description="Your balance week by week, from paychecks, bills and spending.">
              <MoreBackBar onBack={() => setActiveTab('plans')} label="Back to Plans" />
              <PlusGate feature="cashflow" title="4-week cash flow" description="See your balance week by week, from paychecks, bills and spending. This look-ahead is part of Leftly Plus." onBack={() => setActiveTab('plans')} backLabel="Back to Plans">
              <CashFlowSection
                cashFlow={buildCashFlow({
                  today: localToday(),
                  period: payPeriod,
                  bills,
                  templates: recurringTemplates,
                  subscriptions,
                  startingBalance: spendableBalance(accounts),
                  dailySpending: estimateDailySpending({ snapshots: payPeriodHistory, period: payPeriod, expenses, today: localToday(), subscriptions }),
                })}
                formatCurrency={formatCurrency}
                balanceAge={spendableBalanceAge(accounts, localToday())}
                onOpenAccounts={() => setActiveTab('accounts')}
              />
              </PlusGate>
            </SectionShell>
          ) : null}

          {activeTab === 'trends' ? (
            <SectionShell title="Trends & habits" description="Patterns across your finished pay periods.">
              <MoreBackBar onBack={openMoreMenu} />
              <PlusGate feature="trends" title="Trends & habits" description="Patterns across your finished pay periods are part of Leftly Plus." onBack={openMoreMenu} backLabel="Back to More">
                <TrendsSection trends={buildTrends(payPeriodHistory, expenses)} formatCurrency={formatCurrency} />
              </PlusGate>
            </SectionShell>
          ) : null}

          {activeTab === 'upcoming' ? (
            <SectionShell title="Upcoming" description="What is coming up in the next 30 days.">
              <MoreBackBar onBack={openMoreMenu} />
              <UpcomingSection
                items={buildUpcoming({ bills, payPeriod, subscriptions, goals, windowDays: UPCOMING_SCREEN_DAYS, nextPaycheckBills: forecast.projectedBills })}
                formatCurrency={formatCurrency}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'debt' ? (
            <SectionShell title="Debt payoff" description="See when you could be debt free.">
              <MoreBackBar onBack={openMoreMenu} />
              <PlusGate
                feature="debt"
                title="Debt payoff"
                description="Planning when you could be debt free is part of Leftly Plus. Your saved debts are still here to read."
                onBack={openMoreMenu}
                backLabel="Back to More"
                readOnlyContent={<DebtReadOnlyList debts={debts} formatCurrency={formatCurrency} />}
              >
              <DebtSection
                debts={debts}
                cardBalances={accounts
                  .filter((account) => account.kind === 'credit' && account.balance > 0 && !debts.some((debt) => debt.name.trim().toLowerCase() === account.name.trim().toLowerCase()))
                  .map((account) => ({ id: account.id, name: account.name, balance: account.balance }))}
                formatCurrency={formatCurrency}
                onAdd={(debt) => setDebts((current) => [...current, debt])}
                onUpdate={(debt) => setDebts((current) => current.map((item) => (item.id === debt.id ? debt : item)))}
                onDelete={deleteDebt}
              />
              </PlusGate>
            </SectionShell>
          ) : null}

          {activeTab === 'goals' ? (
            <SectionShell title="Savings goals" description="What you are saving for and how far along you are.">
              <MoreBackBar onBack={openMoreMenu} />
              <GoalsSection
                goals={goals}
                cadence={payPeriod?.cadence ?? null}
                formatCurrency={formatCurrency}
                onAdd={(goal) => setGoals((current) => [...current, goal])}
                onUpdate={(goal) => setGoals((current) => current.map((item) => (item.id === goal.id ? goal : item)))}
                onDelete={deleteGoal}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'subscriptions' ? (
            <SectionShell title="Subscriptions" description="What your subscriptions cost and when they renew.">
              <MoreBackBar onBack={openMoreMenu} />
              <SubscriptionsSection
                subscriptions={subscriptions}
                candidates={subscriptionCandidates}
                formatCurrency={formatCurrency}
                onAdd={(subscription) => setSubscriptions((current) => [...current, subscription])}
                onUpdate={(subscription) => setSubscriptions((current) => current.map((item) => (item.id === subscription.id ? subscription : item)))}
                onDelete={deleteSubscription}
                onOpenBillPlan={() => setActiveTab('recurring')}
                newItemRequest={subscriptionAddRequest}
                onFormClosed={() => {
                  setSubscriptionAddRequest(0)
                  setActiveTab('activity')
                }}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'import' ? (
            <SectionShell title="Import transactions" description="Bring in spending from your bank’s CSV file.">
              <MoreBackBar onBack={openMoreMenu} />
              <PlusGate
                feature="import"
                title="Import transactions"
                description="Bringing in spending from your bank's CSV file is part of Leftly Plus. Expenses you already imported stay in Money Out."
                onBack={openMoreMenu}
                backLabel="Back to More"
                readOnlyContent={<ImportUndoOnly expenses={expenses} formatCurrency={formatCurrency} onUndoImport={undoImport} />}
              >
              <ImportCsvSection
                payPeriod={payPeriod}
                expenses={expenses}
                bills={bills}
                accounts={accounts}
                categories={allCategories}
                rules={merchantRules}
                formatCurrency={formatCurrency}
                onImport={importTransactions}
                onUndoImport={undoImport}
              />
              </PlusGate>
            </SectionShell>
          ) : null}

          {activeTab === 'accounts' ? (
            <SectionShell title="Accounts" description="Your balances and net worth, kept on this device.">
              <MoreBackBar onBack={openMoreMenu} />
              <AccountsSection
                accounts={accounts}
                onAdd={(account) => setAccounts((current) => [...current, account])}
                onUpdate={(account) => setAccounts((current) => current.map((item) => (item.id === account.id ? account : item)))}
                onDelete={deleteAccount}
                subscriptionCount={subscriptions.filter((item) => item.active).length}
                onOpenSubscriptions={() => setActiveTab('subscriptions')}
                formatCurrency={formatCurrency}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'categories' ? (
            <SectionShell title="Categories" description="See where bills and spending are grouped for this pay period.">
              <MoreBackBar onBack={openMoreMenu} />
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm leading-6 text-slate-400">
                  Tap a category to see its bills and expenses.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge muted>{categorySummaries.filter((summary) => summary.total > 0).length} active</Badge>
                  <Badge muted>{categorySummaries.reduce((sum, summary) => sum + summary.billCount, 0)} bills</Badge>
                  <Badge muted>{categorySummaries.reduce((sum, summary) => sum + summary.expenseCount, 0)} expenses</Badge>
                </div>
              </div>

              {bills.length === 0 && expenses.length === 0 ? (
                <div className="mb-4">
                  <EmptyState
                    title="No category items yet"
                    text="Set a pay period, add a bill, or log spending and Leftly will group it here."
                    compact
                  />
                </div>
              ) : null}

              {billStatus ? <SuccessMessage>{billStatus}</SuccessMessage> : null}
              {targetStatus ? <SuccessMessage>{targetStatus}</SuccessMessage> : null}

              {bills.length > 0 || expenses.length > 0 ? (
                <div className="mb-4 grid gap-3 rounded-[1.2rem] border border-slate-800/80 bg-slate-950/55 p-3 sm:p-4">
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                    <Field label="Search current-period items">
                      <input autoComplete="off" enterKeyHint="search"
                        type="search"
                        value={currentPeriodSearch}
                        onChange={(event) => setCurrentPeriodSearch(event.target.value)}
                        placeholder="Search by item or category"
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-2 lg:flex">
                      <button
                        type="button"
                        onClick={() => setIsCategorySortOpen((current) => !current)}
                        aria-expanded={isCategorySortOpen}
                        aria-controls="leftly-category-sort"
                        className="button-secondary w-full lg:w-auto"
                      >
                        {isCategorySortOpen ? 'Hide sort' : 'Sort'}
                      </button>
                      <button
                        type="button"
                        onClick={clearCurrentPeriodSearchAndFilter}
                        className="button-secondary w-full lg:w-auto"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {currentPeriodItemFilterOptions.map((option) => (
                      <TabButton
                        key={option.value}
                        label={option.label}
                        active={currentPeriodFilter === option.value}
                        onClick={() => setCurrentPeriodFilter(option.value)}
                      />
                    ))}
                  </div>
                  {isCategorySortOpen ? (
                    <div id="leftly-category-sort" className="border-t border-slate-800/70 pt-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field label="Sort items">
                          <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)}>
                            {sortOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Category order">
                          <select
                            value={categoryOrderMode}
                            onChange={(event) => setCategoryOrderMode(event.target.value as CategoryOrderMode)}
                          >
                            {categoryOrderOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-3">
                {visibleCategorySummaries.length > 0 ? (
                  visibleCategorySummaries.map((summary) => (
                    <CategoryCard
                      key={summary.category}
                      summary={summary}
                      targetProgress={categoryTargetProgressByCategory.get(summary.category) ?? null}
                      targetEditing={targetEditingCategory === summary.category}
                      targetDraft={targetEditingCategory === summary.category ? targetDraft : ''}
                      targetError={targetEditingCategory === summary.category ? targetError : ''}
                      expanded={visibleExpandedCategories.has(summary.category)}
                      onToggle={() => toggleCategory(summary.category)}
                      onMoveUp={() => moveCategory(summary.category, -1)}
                      onMoveDown={() => moveCategory(summary.category, 1)}
                      onStartEditingTarget={() => startEditingCategoryTarget(summary.category)}
                      targetLocked={!isPlus}
                      onTargetDraftChange={setTargetDraft}
                      onSaveTarget={() => saveCategoryTarget(summary.category)}
                      onRemoveTarget={() => removeCategoryTarget(summary.category)}
                      onCancelTargetEdit={cancelEditingCategoryTarget}
                      onToggleBillPaid={toggleBillPaid}
                      onEditBill={startEditBill}
                      onEditExpense={startEditExpense}
                      formatCurrency={formatCurrency}
                      canMoveUp={resolvedCategoryOrder.indexOf(summary.category) > 0}
                      canMoveDown={resolvedCategoryOrder.indexOf(summary.category) < resolvedCategoryOrder.length - 1}
                    />
                  ))
                ) : bills.length > 0 || expenses.length > 0 ? (
                  <EmptyState
                    title="No matching items"
                    text="Try a different search or filter, or clear both to show the full current pay period again."
                    compact
                  />
                ) : null}
              </div>

              <div className="mt-4 leftly-shell-soft">
                <button
                  type="button"
                  onClick={() => setIsManageCategoriesOpen((current) => !current)}
                  aria-expanded={isManageCategoriesOpen}
                  aria-controls="leftly-manage-categories"
                  className="leftly-category-row-header"
                >
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-sm font-semibold text-white">Manage categories</span>
                    <span className="mt-0.5 block text-xs leading-5 text-slate-400">
                      {customCategories.length === 0 ? 'Add your own categories' : `${customCategories.length} custom · ${DEFAULT_CATEGORIES.length} built-in`}
                    </span>
                  </span>
                  <span aria-hidden="true" className={`shrink-0 text-slate-500 transition-transform ${isManageCategoriesOpen || deletingCategory ? 'rotate-90' : ''}`}>›</span>
                </button>
                {isManageCategoriesOpen || deletingCategory ? (
                  <div id="leftly-manage-categories" className="border-t border-slate-800/70 p-3 sm:p-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                <div className="leftly-shell-soft grid gap-4 p-4">
                  <div className="grid gap-1">
                    <p className="text-sm font-semibold text-white">Manage custom categories</p>
                    <p className="text-sm leading-6 text-slate-400">
                      Built-in categories stay locked for now. Custom categories appear everywhere Leftly lets you choose a category.
                    </p>
                  </div>

                  {isPlus ? (
                  <form className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={handleCreateCustomCategory}>
                    <Field label="New custom category">
                      <input autoComplete="off"
                        value={newCustomCategoryName}
                        onChange={(event) => setNewCustomCategoryName(event.target.value)}
                        maxLength={40}
                        placeholder="Medical"
                      />
                    </Field>
                    <button type="submit" className="button-primary w-full self-end sm:w-auto">
                      Add category
                    </button>
                  </form>
                  ) : (
                    <button type="button" onClick={openUpgrade} className="button-primary flex w-full items-center justify-center gap-2 sm:w-auto" data-plus-feature="add-category">
                      Add category <PlusBadge />
                    </button>
                  )}

                  {categoryError ? <FormMessage>{categoryError}</FormMessage> : null}
                  {categoryStatus ? <SuccessMessage>{categoryStatus}</SuccessMessage> : null}

                  {customCategories.length === 0 ? (
                    <EmptyState
                      title="No custom categories yet"
                      text="Create one here and it will show up in bills, expenses, Quick Add, Repeating items, setup, and preferences."
                      compact
                    />
                  ) : (
                    <div className="grid gap-3">
                      {customCategories.map((category) => (
                        <div key={category} className="leftly-shell-faint grid gap-3 p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white">{category}</p>
                              <p className="mt-1 text-xs leading-5 text-slate-400">
                                Custom category
                              </p>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <button type="button" onClick={() => startRenamingCategory(category)} className="button-secondary w-full sm:w-auto">
                                Rename
                              </button>
                              <button type="button" onClick={() => startDeletingCategory(category)} className="button-secondary w-full sm:w-auto">
                                Delete
                              </button>
                            </div>
                          </div>

                          {renamingCategory === category ? (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                              <Field label="Rename category">
                                <input autoComplete="off"
                                  value={renameCategoryDraft}
                                  onChange={(event) => setRenameCategoryDraft(event.target.value)}
                                  maxLength={40}
                                  autoFocus
                                />
                              </Field>
                              <button type="button" onClick={() => handleRenameCustomCategory(category)} className="button-primary w-full self-end sm:w-auto">
                                Save
                              </button>
                              <button type="button" onClick={cancelRenamingCategory} className="button-secondary w-full self-end sm:w-auto">
                                Cancel
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="leftly-shell-soft grid gap-3 p-4">
                  <div className="grid gap-1">
                    <p className="text-sm font-semibold text-white">Built-in categories</p>
                    <p className="text-sm leading-6 text-slate-400">
                      These defaults cannot be renamed or deleted in this version, but they still participate in sorting and reassignment.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    {DEFAULT_CATEGORIES.map((category) => (
                      <div key={category} className="leftly-shell-faint flex items-center justify-between gap-3 p-3">
                        <p className="text-sm font-medium text-white">{category}</p>
                        <Badge muted>Built-in</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {deletingCategory ? (
                <div className="mt-4 leftly-shell-soft grid gap-3 border border-amber-500/20 bg-amber-500/10 p-4">
                  <div className="grid gap-1">
                    <p className="text-sm font-semibold text-white">Delete custom category</p>
                    <p className="text-sm leading-6 text-slate-300">
                      Delete <span className="font-semibold">{deletingCategory}</span>
                      {deleteCategorySummary?.requiresReplacement
                        ? ' and reassign everything it touches before removal.'
                        : ' directly because no bills, expenses, templates, preferences, setup data, or historical transactions reference it.'}
                    </p>
                    {deleteCategorySummary ? (
                      <p className="text-xs leading-5 text-amber-100/90">
                        {deleteCategorySummary.activeTargetCount > 0 ? 'Its active target will be removed.' : 'It has no active target.'}{' '}
                        {deleteCategorySummary.historicalTargetSnapshotCount > 0
                          ? `${deleteCategorySummary.historicalTargetSnapshotCount} history snapshot${deleteCategorySummary.historicalTargetSnapshotCount === 1 ? '' : 's'} will lose this target record.`
                          : 'No history snapshots contain this target.'}{' '}
                        Targets are removed, not transferred.
                      </p>
                    ) : null}
                  </div>

                  {deleteCategorySummary?.requiresReplacement && deleteCategoryCounts ? (
                    <>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="leftly-data-stat">
                          <p className="leftly-data-stat-label">Current references</p>
                          <p className="leftly-data-stat-value">
                            {deleteCategorySummary.currentReferenceCount}
                          </p>
                        </div>
                        <div className="leftly-data-stat">
                          <p className="leftly-data-stat-label">Historical references</p>
                          <p className="leftly-data-stat-value">
                            {deleteCategorySummary.historicalReferenceCount}
                          </p>
                        </div>
                        <div className="leftly-data-stat">
                          <p className="leftly-data-stat-label">Active targets removed</p>
                          <p className="leftly-data-stat-value">{deleteCategorySummary.activeTargetCount}</p>
                        </div>
                        <div className="leftly-data-stat">
                          <p className="leftly-data-stat-label">History target records removed</p>
                          <p className="leftly-data-stat-value">{deleteCategorySummary.historicalTargetSnapshotCount}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs leading-5 text-slate-300 sm:grid-cols-2">
                        <p>Active bills: {deleteCategoryCounts.activeBills}</p>
                        <p>Active expenses: {deleteCategoryCounts.activeExpenses}</p>
                        <p>Repeating items: {deleteCategoryCounts.recurringTemplates}</p>
                        <p>Preferences / setup: {deleteCategoryCounts.preferences + deleteCategoryCounts.setupDraft}</p>
                        <p>History bills: {deleteCategoryCounts.historyBills}</p>
                        <p>History expenses: {deleteCategoryCounts.historyExpenses}</p>
                        <p>Active targets: {deleteCategorySummary.activeTargetCount}</p>
                        <p>History target records: {deleteCategorySummary.historicalTargetSnapshotCount}</p>
                      </div>
                      <p className="text-xs leading-5 text-slate-300">
                        Choose a replacement only for bills, expenses, templates, preferences, setup data, and historical transactions. Deleted targets will not transfer to {deleteReplacementCategory}.
                      </p>
                      <Field label="Replacement category">
                        <select
                          value={deleteReplacementCategory}
                          onChange={(event) => setDeleteReplacementCategory(event.target.value as BudgetCategory)}
                        >
                          {allCategories
                            .filter((category) => category !== deletingCategory)
                            .map((category) => (
                              <option key={category} value={category}>
                                {category}
                              </option>
                            ))}
                        </select>
                      </Field>
                    </>
                  ) : null}

                  <div className="leftly-action-grid">
                    <button type="button" onClick={handleDeleteCustomCategory} className="button-primary w-full sm:w-auto">
                      Confirm delete
                    </button>
                    <button type="button" onClick={cancelDeletingCategory} className="button-secondary w-full sm:w-auto">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

                  </div>
                ) : null}
              </div>
            </SectionShell>
          ) : null}

          {activeTab === 'recurring' ? (
            <SectionShell
              title="Repeating items"
              description="Save recurring bills and planned items here. Apply them to a pay period when you need them."
            >
              <MoreBackBar onBack={openMoreMenu} />
              {payPeriod && hasActiveBillPlanItems ? (
                <div className="mb-4 flex flex-col gap-3 rounded-[1.3rem] border border-cyan-400/15 bg-cyan-400/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">Apply saved items to this pay period</p>
                    <p className="mt-1 text-sm leading-6 text-slate-400">
                      Pull in recurring bills and planned spending without starting a new period.
                    </p>
                  </div>
                  <button type="button" onClick={openBillPlanApply} className="button-secondary w-full sm:w-auto">
                    Apply repeating items to this pay period
                  </button>
                </div>
              ) : null}
              <PlusCompactGate feature="horizon-summary" title="Planning horizon" description="See your Repeating items across future pay periods.">
                <PlanningHorizonSummary horizon={planningHorizon} formatCurrency={formatCurrency} onView={openPlanningHorizon} />
              </PlusCompactGate>
              {payPeriod ? (
                <div className="mb-4 leftly-shell-soft p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">Bills in this pay period from Repeating items</p>
                      <p className="mt-1 text-sm leading-6 text-slate-400">
                        Tap ✓ to mark a bill paid, or tap the bill to edit it.
                      </p>
                    </div>
                    {recurringBills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        <Badge muted>{recurringBillSummary.unpaidCount} unpaid</Badge>
                        <Badge muted>{recurringBillSummary.paidCount} paid</Badge>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4">
                    <BillPaymentSummaryBlock summary={recurringBillSummary} formatCurrency={formatCurrency} label="repeating bills paid" />
                  </div>

                  {recurringBills.length > 0 ? (
                    <div className="mt-4 grid gap-2.5">
                      {recurringBills.map((bill) => (
                        <ItemRow
                          key={bill.id}
                          title={bill.name}
                          subtitle={`Due ${formatCompactDateLabel(bill.dueDate)} · ${bill.category}${isCarriedOverBill(bill) ? ' · Carried over' : ''}${bill.isEstimate ? ' · Estimate' : ''}`}
                          amount={formatCurrency(bill.amount)}
                          status={bill.isPaid ? (bill.paidDate ? `Paid ${formatCompactDateLabel(bill.paidDate)}` : 'Paid') : 'Unpaid'}
                          statusTone={bill.isPaid ? 'success' : 'warning'}
                          onOpen={() => startEditBill(bill)}
                          openLabel={`Edit bill ${bill.name}`}
                          quickAction={<PaidToggle isPaid={bill.isPaid} name={bill.name} onToggle={() => toggleBillPaid(bill.id)} />}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4">
                      <EmptyState
                        title="No repeating bills in this period"
                        text="Apply repeating items to this pay period to bring recurring bills here, then mark them paid as they are completed."
                        compact
                      />
                    </div>
                  )}
                </div>
              ) : null}
              {billPlanMessage ? (
                <div className="leftly-banner-success mb-4">
                  {billPlanMessage}
                </div>
              ) : null}
              <RecurringSection
                categories={allCategories}
                templates={recurringTemplates}
                payCadence={payPeriod?.cadence ?? null}
                openTemplateId={repeatingEditId}
                newItemRequest={repeatingAddRequest}
                onFormClosed={() => {
                  setRepeatingEditId(null)
                  setRepeatingAddRequest(0)
                  setActiveTab('activity')
                }}
                onAddTemplate={addRecurringTemplate}
                onAddTemplates={addRecurringTemplates}
                onUpdateTemplate={updateRecurringTemplate}
                onDeleteTemplate={deleteRecurringTemplate}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'history' ? (
            <SectionShell title="History" description="Review finished pay periods saved on this device.">
              <MoreBackBar onBack={openMoreMenu} />
              <PlusCompactGate feature="history-insights" title="Pay period insights" description="See averages and trends across your finished pay periods. Your saved History stays below.">
                <HistoryInsightsSummaryCard
                  insights={payPeriodInsights}
                  formatCurrency={formatCurrency}
                  onViewInsights={openPayPeriodInsights}
                />
              </PlusCompactGate>
              {historyStartSnapshot ? (
                <div className="mb-5">
                  <StartFromHistoryPanel
                    key={historyStartSnapshot.id}
                    snapshot={historyStartSnapshot}
                    isOpen={Boolean(historyStartSnapshot)}
                    onClose={() => setHistoryStartSnapshot(null)}
                    onSubmit={handleStartFromHistory}
                  />
                </div>
              ) : null}
              <HistorySection
                snapshots={payPeriodHistory}
                selectedSnapshot={null}
                onSelectSnapshot={openHistorySnapshot}
                onUseAsStartingPoint={useHistorySnapshotAsStartingPoint}
                onExportSnapshotCsv={exportHistorySnapshotCsv}
                onBackToList={() => closeHistorySnapshot()}
                onDeleteSnapshot={deleteHistorySnapshot}
                formatCurrency={formatCurrency}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'data' ? (
            <SectionShell title="Data & backup" description="Back up or restore the Leftly data stored only on this device.">
              <MoreBackBar onBack={openMoreMenu} />
              <DataSection
                backupSummary={backupSummary}
                categories={allCategories}
                preferences={preferences}
                onPreferencesChange={handlePreferencesChange}
                onLocalDataReloaded={reloadLocalStateFromStorage}
                onExport={exportBackup}
                onImportFile={importBackupFile}
                onExportCurrentPeriodCsv={exportCurrentPeriodCsv}
                onExportAllHistoryCsv={exportAllHistoryCsv}
                onLoadDemoData={loadDemoData}
                onReset={handleReset}
                statusMessage={dataMessage}
                errorMessage={dataError}
                isImporting={isImportingBackup}
                isNative={isNativePlatform()}
              />
            </SectionShell>
          ) : null}

          {activeTab === 'help' ? (
            <SectionShell
              title="Help"
              description="Learn the basics, check your app version, or find support."
            >
              <MoreBackBar onBack={openMoreMenu} />
              <HelpAboutFeedbackSection
                canInstall={pwa.canInstall}
                hasInstallPrompt={pwa.hasInstallPrompt}
                isInstalled={pwa.isInstalled}
                onInstall={pwa.install}
                offlineCapabilityStatus={pwa.offlineCapabilityStatus}
                isRetryingOfflineSetup={pwa.isRetryingOfflineSetup}
                onRetryOfflineSetup={pwa.retryOfflineSetup}
                isNative={isNativePlatform()}
              />
            </SectionShell>
          ) : null}

          {editingItem ? (
            <EditItemPanel
              key={`${editingItem.kind}:${editingItem.item.id}`}
              target={editingItem}
              categories={allCategories}
              accounts={accounts}
              isOpen={Boolean(editingItem)}
              onClose={() => setEditingItem(null)}
              onSaveBill={saveEditedBill}
              onSaveExpense={saveEditedExpense}
              onDelete={(target) => (target.kind === 'bill' ? deleteBill(target.item.id) : deleteExpense(target.item.id))}
              repeatingItemName={editingRepeatingTemplate?.name}
              onEditRepeatingItem={editingRepeatingTemplate ? () => editRepeatingItem(editingRepeatingTemplate.id) : undefined}
            />
          ) : null}
          <ApplyBillPlanPanel
            activePayPeriod={payPeriod}
            templates={recurringTemplates}
            bills={bills}
            expenses={expenses}
            isOpen={isApplyBillPlanOpen}
            onClose={() => setIsApplyBillPlanOpen(false)}
            onApply={handleApplyBillPlan}
          />
          </div>
        </section>

        <RealAmountOverlay
          bill={bills.find((bill) => bill.id === realAmountBillId) ?? null}
          formatCurrency={formatCurrency}
          onCancel={() => setRealAmountBillId(null)}
          onConfirm={confirmRealAmount}
        />

        <UndoSnackbar
          action={undoAction && undoAction.scope === (payPeriod ? `${payPeriod.startDate}|${payPeriod.endDate}` : '') ? undoAction : null}
          onDismiss={() => setUndoAction(null)}
        />

        <MobileTabBar
          activeTab={
            activeBottomNavTab
          }
          hasPayPeriod={Boolean(payPeriod)}
          quickAddOverlayId={quickAddOverlayId}
          moreOverlayId={moreOverlayId}
          isQuickAddOpen={activeOverlay === 'quick-add'}
          isMoreOpen={activeOverlay === 'more'}
          onOverview={() => setActiveTab('overview')}
          onQuickAdd={() => {
            if (payPeriod) {
              openQuickAddExpense()
              return
            }
            if (isFirstRun) {
              openSetup()
              return
            }
            // Saved data but no active paycheck (e.g. categories changed before setup): use the Paycheck form.
            setActiveTab('income')
          }}
          onActivity={() => setActiveTab('activity')}
          onPlans={() => setActiveTab('plans')}
          onMore={openMoreMenu}
        />
      </div>
      <AppOverlay
        id={quickAddOverlayId}
        isOpen={activeOverlay === 'quick-add'}
        title="Add expense"
        description="Log spending in your current pay period."
        desktopPresentation="dialog"
        initialFocusRef={quickAddNameInputRef}
        closeLabel="Close Quick Add"
        onClose={closeQuickAddExpense}
      >
        {quickAddOverlayContent}
      </AppOverlay>
      <AppOverlay
        id="leftly-quick-bill-overlay"
        isOpen={activeOverlay === 'quick-bill'}
        title="One-time bill"
        description="Add a one-time bill to this pay period."
        desktopPresentation="dialog"
        initialFocusRef={quickBillNameInputRef}
        closeLabel="Close One-time bill"
        onClose={closeQuickAddBill}
      >
        {quickBillOverlayContent}
      </AppOverlay>
      <AppOverlay
        id={moreOverlayId}
        isOpen={activeOverlay === 'more'}
        title="More"
        description="Open the parts of Leftly that do not fit in the main navigation."
        desktopPresentation="drawer"
        initialFocusRef={moreFirstItemRef}
        closeLabel="Close More menu"
        onClose={() => {
          setActiveOverlay(null)
          window.setTimeout(() => {
            overlayTriggerRef.current?.focus()
          }, 0)
        }}
      >
        {moreOverlayContent}
      </AppOverlay>
      <AppOverlay
        id="leftly-planning-horizon-overlay"
        isOpen={activeOverlay === 'planning-horizon'}
        title="Planning horizon"
        description="Projected occurrences from active Repeating items across future estimated pay periods."
        desktopPresentation="dialog"
        desktopSize="wide"
        closeLabel="Close planning horizon"
        onClose={closePlanningHorizon}
      >
        <PlanningHorizonDetail
          horizon={planningHorizon}
          planNames={planningPlanNames}
          planFilter={effectivePlanningPlanFilter}
          horizonLength={planningHorizonLength}
          formatCurrency={formatCurrency}
          onPlanFilterChange={setPlanningPlanFilter}
          onHorizonLengthChange={setPlanningHorizonLength}
        />
      </AppOverlay>
      <AppOverlay
        id="leftly-forecast-overlay"
        isOpen={activeOverlay === 'forecast'}
        title="Next paycheck forecast"
        description="An estimate based on your current pay-period cadence and enabled Repeating items."
        desktopPresentation="dialog"
        desktopSize="wide"
        closeLabel="Close next paycheck forecast"
        onClose={closeForecast}
      >
        <ForecastDetail
          forecast={forecastScenario}
          incomeDraft={forecastIncomeDraft}
          incomeError={forecastIncomeError}
          includeCarryover={includeForecastCarryover}
          defaultIncome={defaultForecastIncome}
          formatCurrency={formatCurrency}
          onIncomeChange={updateForecastIncome}
          onCarryoverChange={setIncludeForecastCarryover}
          onReset={() => {
            setForecastIncomeDraft(String(defaultForecastIncome))
            setForecastIncomeError('')
            setIncludeForecastCarryover(false)
          }}
        />
      </AppOverlay>
      <AppOverlay
        id="leftly-pay-period-insights-overlay"
        isOpen={activeOverlay === 'insights'}
        title="Pay period insights"
        description="Descriptive summaries from archived pay periods only."
        desktopPresentation="dialog"
        desktopSize="wide"
        closeLabel="Close pay period insights"
        onClose={closePayPeriodInsights}
      >
        <PayPeriodInsightsPanel
          insights={payPeriodInsights}
          onRangeChange={setInsightRange}
          formatCurrency={formatCurrency}
        />
      </AppOverlay>
      <AppOverlay
        id="leftly-history-detail-overlay"
        isOpen={activeOverlay === 'history-detail' && Boolean(selectedHistorySnapshot)}
        title={selectedHistorySnapshot?.label ?? 'Archived pay period'}
        description="Read-only details from this archived pay period."
        desktopPresentation="drawer"
        desktopSize="wide"
        closeLabel="Close history details"
        onClose={() => closeHistorySnapshot()}
      >
        {selectedHistorySnapshot ? (
          <HistorySection
            snapshots={payPeriodHistory}
            selectedSnapshot={selectedHistorySnapshot}
            onSelectSnapshot={openHistorySnapshot}
            onUseAsStartingPoint={useHistorySnapshotAsStartingPoint}
            onExportSnapshotCsv={exportHistorySnapshotCsv}
            onBackToList={() => closeHistorySnapshot()}
            onDeleteSnapshot={deleteHistorySnapshot}
            formatCurrency={formatCurrency}
          />
        ) : null}
      </AppOverlay>
      {pendingConfirmation ? (
        <ConfirmActionOverlay
          isOpen={activeOverlay === 'confirm-action'}
          title={pendingConfirmation.title}
          description={pendingConfirmation.description}
          details={pendingConfirmation.details}
          confirmLabel={pendingConfirmation.confirmLabel}
          isSubmitting={isConfirming}
          onCancel={cancelConfirmation}
          onConfirm={confirmPendingAction}
        />
      ) : null}
      <PwaLifecycle isBlockingInteraction={isBlockingInteraction} pwa={pwa} />
      <input
        ref={landingBackupInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          importBackupFile(event.target.files?.[0] ?? null)
          event.currentTarget.value = ''
        }}
      />
    </main>
  )
}

function sortItems(items: BudgetItem[], sortMode: SortMode) {
  return [...items].sort((a, b) => {
    if (sortMode === 'amount-desc') {
      return b.amount - a.amount || a.name.localeCompare(b.name)
    }

    if (sortMode === 'amount-asc') {
      return a.amount - b.amount || a.name.localeCompare(b.name)
    }

    if (sortMode === 'date') {
      const aDate = a.kind === 'bill' ? a.dueDate ?? '' : a.date ?? ''
      const bDate = b.kind === 'bill' ? b.dueDate ?? '' : b.date ?? ''
      return aDate.localeCompare(bDate) || a.name.localeCompare(b.name)
    }

    return a.name.localeCompare(b.name)
  })
}

function matchesCurrentPeriodFilter(item: BudgetItem, filter: CurrentPeriodItemFilter) {
  if (filter === 'all') {
    return true
  }

  if (filter === 'bills') {
    return item.kind === 'bill'
  }

  if (filter === 'expenses') {
    return item.kind === 'expense' && !item.setAsideForTemplateId
  }

  if (filter === 'set-asides') {
    return item.kind === 'expense' && Boolean(item.setAsideForTemplateId)
  }

  if (filter === 'unpaid-bills') {
    return item.kind === 'bill' && !item.isPaid
  }

  return item.kind === 'bill' && Boolean(item.isPaid)
}

export default App
