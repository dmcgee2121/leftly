import { buildLeftlyBackup, loadAccounts, loadActiveBudgetPeriod, loadBills, loadCategoryOrder, loadCategoryOrderMode, loadCategoryTargets, loadCustomCategories, loadDebts, loadExpenses, loadGoals, loadMerchantRules, loadPayPeriodHistory, loadPreferences, loadRecurringTemplates, loadSortMode, loadSubscriptions, serializeLeftlyBackup } from './storage'
import { collectLeftlyEntries } from './durableStore'
import { localToday } from './accounts'
import { downloadTextFile } from './native'

/**
 * Builds a backup straight from what is saved on this device, without the normal app running.
 * Only reads saved data; never writes or deletes anything.
 */
export function buildEmergencyBackupFile(now: Date = new Date()): { filename: string; content: string } {
  const day = localToday(now)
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
    return { filename: `leftly-backup-${day}.json`, content: serializeLeftlyBackup(backup) }
  } catch {
    // Last resort: a plain copy of everything Leftly has saved, so nothing is lost.
    const entries = collectLeftlyEntries(window.localStorage)
    return { filename: `leftly-raw-data-${day}.json`, content: JSON.stringify(entries, null, 2) }
  }
}

export async function downloadEmergencyBackup() {
  const file = buildEmergencyBackupFile()
  await downloadTextFile(file.filename, file.content, 'application/json')
  return file.filename
}
