// Decides when Overview gently suggests saving a backup file.
// Shown from day 1 once the person has real data (never on the empty first-run screen), when there is
// no backup from the last 14 days, and not while the person has chosen "Later" (7 days).

export const BACKUP_REMINDER_SNOOZE_KEY = 'leftly.backupReminderSnoozedUntil'
export const BACKUP_REMINDER_INTERVAL_DAYS = 14
export const BACKUP_REMINDER_SNOOZE_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export function shouldShowBackupReminder(params: {
  /** True once the person has any saved data (setup finished, a bill, an expense, a repeating item...). */
  hasData: boolean
  lastBackupAt?: string | null
  snoozedUntil?: string | null
  now?: Date
}) {
  const now = (params.now ?? new Date()).getTime()
  if (!params.hasData) return false

  const snoozedUntil = params.snoozedUntil ? Date.parse(params.snoozedUntil) : NaN
  if (Number.isFinite(snoozedUntil) && snoozedUntil > now) return false

  const lastBackup = params.lastBackupAt ? Date.parse(params.lastBackupAt) : NaN
  if (!Number.isFinite(lastBackup)) return true
  return now - lastBackup >= BACKUP_REMINDER_INTERVAL_DAYS * DAY_MS
}

export function describeLastBackup(lastBackupAt?: string | null, now = new Date()) {
  const lastBackup = lastBackupAt ? Date.parse(lastBackupAt) : NaN
  if (!Number.isFinite(lastBackup)) return 'You haven’t saved a backup yet.'
  const days = Math.max(0, Math.floor((now.getTime() - lastBackup) / DAY_MS))
  return `Your last backup was ${days} day${days === 1 ? '' : 's'} ago.`
}

export function loadBackupReminderSnooze(): string | null {
  try {
    return window.localStorage.getItem(BACKUP_REMINDER_SNOOZE_KEY)
  } catch {
    return null
  }
}

export function snoozeBackupReminder(now = new Date()) {
  const until = new Date(now.getTime() + BACKUP_REMINDER_SNOOZE_DAYS * DAY_MS).toISOString()
  try {
    window.localStorage.setItem(BACKUP_REMINDER_SNOOZE_KEY, until)
  } catch {
    // If storage is unavailable the reminder simply shows again next launch.
  }
  return until
}
