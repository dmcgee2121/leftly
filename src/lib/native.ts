import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

export const NATIVE_AUTH_CALLBACK_URL = 'com.leftly.app://auth/callback'

export function isNativePlatform() {
  return Capacitor.isNativePlatform()
}

export function getAuthRedirectUrl() {
  return isNativePlatform() ? NATIVE_AUTH_CALLBACK_URL : window.location.origin
}

/** True when the person closed the share sheet without saving or sending anything. */
export function isShareCancelled(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return /cancel/i.test(message)
}

/**
 * Saves or shares a file. Returns true when it was saved (web download started, or the share sheet
 * finished) and false when the person cancelled the share sheet. Other failures throw.
 */
export async function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (!isNativePlatform()) {
    const blob = new Blob([content], { type: mimeType })
    const url = window.URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    window.URL.revokeObjectURL(url)
    return true
  }

  const path = `leftly-exports/${filename}`
  const file = await Filesystem.writeFile({
    path,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  })

  try {
    await Share.share({
      title: filename,
      files: [file.uri],
      dialogTitle: `Save or share ${filename}`,
    })
    return true
  } catch (error) {
    if (isShareCancelled(error)) return false
    throw error
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined)
  }
}
