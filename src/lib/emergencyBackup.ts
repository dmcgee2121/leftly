import { buildLeftlyBackup, loadAccounts, loadActiveBudgetPeriod, loadBills, loadCategoryOrder, loadCategoryOrderMode, loadCategoryTargets, loadCustomCategories, loadDebts, loadExpenses, loadGoals, loadMerchantRules, loadPayPeriodHistory, loadPreferences, loadRecurringTemplates, loadSortMode, loadSubscriptions, serializeLeftlyBackup } from './storage'
import { localToday } from './accounts'
import { downloadTextFile } from './native'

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
      if (key && key.startsWith('leftly.')) keys.push(key)
    }
    for (const key of keys) {
      try {
        const value = storage.getItem(key)
        if (value === null) continue
        entries[key] = value
        try {
          JSON.parse(value)
        } catch {
          damagedKeys.push(key)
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
  await downloadTextFile(file.filename, file.content, 'application/json')
  return file
}
