import { describe, expect, it } from 'vitest'
import { isShareCancelled } from '../src/lib/native'
import { describeLastBackup, shouldShowBackupReminder, snoozeBackupReminder } from '../src/lib/backupReminder'

const now = new Date('2026-11-20T12:00:00Z')
const daysAgo = (days: number) => new Date(now.getTime() - days * 864e5).toISOString()

describe('backup reminder', () => {
  it('starts on day 1 once there is data, never on an empty app', () => {
    expect(shouldShowBackupReminder({ hasData: false, now })).toBe(false)
    expect(shouldShowBackupReminder({ hasData: true, now })).toBe(true)
  })

  it('stays quiet right after a backup and comes back after 14 days', () => {
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: daysAgo(0), now })).toBe(false)
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: daysAgo(13), now })).toBe(false)
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: daysAgo(14), now })).toBe(true)
  })

  it('Later snoozes for 7 days', () => {
    const until = snoozeBackupReminder(now)
    expect(Date.parse(until) - now.getTime()).toBe(7 * 864e5)
  })

  it('ignores an unreadable backup date', () => {
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: 'nonsense', now })).toBe(true)
  })

  it('treats a cancelled share sheet as not saved', () => {
    expect(isShareCancelled(new Error('Share canceled'))).toBe(true)
    expect(isShareCancelled(new Error('Share cancelled'))).toBe(true)
    expect(isShareCancelled(new Error('disk full'))).toBe(false)
    expect(isShareCancelled(undefined)).toBe(false)
  })

  it('shows when the last backup is 14 or more days old', () => {
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: daysAgo(10), now })).toBe(false)
    expect(shouldShowBackupReminder({ hasData: true, lastBackupAt: daysAgo(14), now })).toBe(true)
  })

  it('respects Later until the snooze ends', () => {
    const later = new Date(now.getTime() + 5 * 864e5).toISOString()
    expect(shouldShowBackupReminder({ hasData: true, snoozedUntil: later, now })).toBe(false)
    expect(shouldShowBackupReminder({ hasData: true, snoozedUntil: daysAgo(1), now })).toBe(true)
  })

  it('describes the last backup in plain words', () => {
    expect(describeLastBackup(null, now)).toBe('You haven’t saved a backup yet.')
    expect(describeLastBackup(daysAgo(1), now)).toBe('Your last backup was 1 day ago.')
    expect(describeLastBackup(daysAgo(45), now)).toBe('Your last backup was 45 days ago.')
  })
})
