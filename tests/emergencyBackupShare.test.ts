import { beforeEach, describe, expect, it, vi } from 'vitest'

const downloadTextFile = vi.fn()
vi.mock('../src/lib/native', () => ({ downloadTextFile: (...args: unknown[]) => downloadTextFile(...args) }))

import { downloadEmergencyBackup } from '../src/lib/emergencyBackup'

describe('emergency backup save', () => {
  beforeEach(() => {
    downloadTextFile.mockReset()
  })

  it('returns the file when it was saved', async () => {
    downloadTextFile.mockResolvedValue(true)
    const file = await downloadEmergencyBackup()
    expect(file.filename).toMatch(/\.json$/)
  })

  it('throws when the share sheet was cancelled, so no "Backup created" message is shown', async () => {
    downloadTextFile.mockResolvedValue(false)
    await expect(downloadEmergencyBackup()).rejects.toThrow()
  })
})
