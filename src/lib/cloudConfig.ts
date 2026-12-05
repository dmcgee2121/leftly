import { isNativePlatform } from './native'

type CloudMode = 'disabled' | 'missing-config' | 'ready'

export type LeftlyCloudConfig = {
  enabled: boolean
  mode: CloudMode
  supabaseUrl: string
  supabasePublishableKey: string
}

function isTruthyEnv(value: string | undefined) {
  return value === '1' || value?.toLowerCase() === 'true' || value?.toLowerCase() === 'yes' || value?.toLowerCase() === 'on'
}

/** Text for the small chip at the top of the app. Budget data always stays on this device; cloud backup is an optional extra. */
export function getStorageChipLabel(config: Pick<LeftlyCloudConfig, 'enabled' | 'mode'>) {
  return config.enabled && config.mode === 'ready' ? 'Cloud backup optional' : 'Local only'
}

export function getLeftlyCloudConfig(): LeftlyCloudConfig {
  // Cloud backup is hidden in the Android app for the 1.0 launch (approved plan, decision 2).
  // A native build can opt back in with VITE_LEFTLY_CLOUD_NATIVE_ENABLED=true.
  const enabled =
    isTruthyEnv(import.meta.env.VITE_LEFTLY_CLOUD_ENABLED) &&
    (!isNativePlatform() || isTruthyEnv(import.meta.env.VITE_LEFTLY_CLOUD_NATIVE_ENABLED))
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
  const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

  if (!enabled) {
    return {
      enabled: false,
      mode: 'disabled',
      supabaseUrl,
      supabasePublishableKey,
    }
  }

  if (!supabaseUrl || !supabasePublishableKey) {
    return {
      enabled: true,
      mode: 'missing-config',
      supabaseUrl,
      supabasePublishableKey,
    }
  }

  return {
    enabled: true,
    mode: 'ready',
    supabaseUrl,
    supabasePublishableKey,
  }
}
