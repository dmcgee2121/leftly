import { buildLeftlyBackup, loadAccounts, loadActiveBudgetPeriod, loadBills, loadCategoryOrder, loadCategoryOrderMode, loadCategoryTargets, loadCustomCategories, loadDebts, loadExpenses, loadGoals, loadMerchantRules, loadPayPeriodHistory, loadPreferences, loadRecurringTemplates, loadSortMode, loadSubscriptions, serializeLeftlyBackup } from './storage'
import { localToday } from './accounts'
import { downloadTextFile } from './native'

// Every saved key is either JSON text or intentionally plain text. Only JSON keys are checked for damage.
// tests/reliability.test.ts fails if a new 'leftly.*' key in src/ is not listed in one of these.
export const PLAIN_TEXT_KEYS: readonly string[] = [
  'leftly.activeTab',
  'leftly.backupReminderSnoozedUntil',
  'leftly.offlineReadyNoticeSeen',
  'leftly.storageProbe',
  // Plus entitlement keys: device-only, listed here so they are classified, but never copied into a backup.
  'leftly.plusDebug',
  'leftly.plusCache',
  'leftly.plusTestLock',
]
const NEVER_BACKED_UP_KEYS: readonly string[] = ['leftly.plusDebug', 'leftly.plusCache', 'leftly.plusTestLock']
export const JSON_KEYS: readonly string[] = [
  'leftly.activeBudgetPeriod',
  'leftly.bills',
  'leftly.expenses',
  'leftly.accounts',
  'leftly.merchantRules',
  'leftly.subscriptions',
  'leftly.goals',
  'leftly.debts',
  'leftly.lastExpenseAccountId',
  'leftly.recurringTemplates',
  'leftly.payPeriodHistory',
  'leftly.sortMode',
  'leftly.categoryOrder',
  'leftly.categoryOrder.mode',
  'leftly.categoryTargets',
  'leftly.customCategories',
  'leftly.preferences',
  'leftly.setupDraft',
  'leftly.dataSafetyMeta',
  'leftly.durableSnapshot.v1',
]

export type EmergencyBackupFile = { filename: string; content: string; damagedKeys: string[] }

/** Every leftly.* value exactly as stored (text), plus the names of any that are not readable JSON. Read-only. */
export function readRawLeftlyData() {
  const entries: Record<string, string> = {}
  const damagedKeys: string[] = []
  const keys: string[] = []
  try {
    const storage = window.localStorage
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key && key.startsWith('leftly.') && !NEVER_BACKED_UP_KEYS.includes(key)) keys.push(key)
    }
    for (const key of keys) {
      try {
        const value = storage.getItem(key)
        if (value === null) continue
        entries[key] = value
        if (!PLAIN_TEXT_KEYS.includes(key)) {
          try {
            JSON.parse(value)
          } catch {
            damagedKeys.push(key)
          }
        }
      } catch {
        damagedKeys.push(key)
      }
    }
  } catch {
    damagedKeys.push('(browser storage could not be read)')
  }
  return { entries, damagedKeys }
}

/**
 * Builds a backup straight from what is saved on this device, without the normal app running.
 * It holds the normal backup AND a verbatim raw copy of every saved value, so damaged data is never lost.
 * Only reads saved data; never writes or deletes anything.
 */
export function buildEmergencyBackupFile(now: Date = new Date()): EmergencyBackupFile {
  const day = localToday(now)
  const raw = readRawLeftlyData()
  const emergencyRaw = { note: 'Exact copy of everything Leftly had saved, including damaged values.', damagedKeys: raw.damagedKeys, entries: raw.entries }
  try {
    const customCategories = loadCustomCategories()
    const backup = buildLeftlyBackup({
      activeBudgetPeriod: loadActiveBudgetPeriod(),
      bills: loadBills(),
      expenses: loadExpenses(),
      recurringTemplates: loadRecurringTemplates(),
      payPeriodHistory: loadPayPeriodHistory(),
      categoryTargets: loadCategoryTargets(),
      categoryOrder: loadCategoryOrder(customCategories),
      customCategories,
      categoryOrderMode: loadCategoryOrderMode(),
      sortMode: loadSortMode(),
      preferences: loadPreferences(),
      accounts: loadAccounts(),
      merchantRules: loadMerchantRules(),
      subscriptions: loadSubscriptions(),
      goals: loadGoals(),
      debts: loadDebts(),
    })
    return { filename: `leftly-backup-${day}.json`, content: JSON.stringify({ ...JSON.parse(serializeLeftlyBackup(backup)), emergencyRaw }, null, 2), damagedKeys: raw.damagedKeys }
  } catch {
    return { filename: `leftly-raw-data-${day}.json`, content: JSON.stringify({ emergencyRaw }, null, 2), damagedKeys: raw.damagedKeys }
  }
}

export async function downloadEmergencyBackup() {
  const file = buildEmergencyBackupFile()
  const saved = await downloadTextFile(file.filename, file.content, 'application/json')
  // A cancelled share sheet means nothing was saved, so callers must not say "Backup created".
  if (!saved) throw new Error('Backup was not saved')
  return file
}
