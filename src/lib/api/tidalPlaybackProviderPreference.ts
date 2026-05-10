import { safeStorageGetItem } from "@/lib/utils/safeStorage";

export type TidalPlaybackProviderPreference = "qobuz-first" | "hifi-first";

export const TIDAL_PLAYBACK_PROVIDER_STORAGE_KEY = "tidal-playback-provider";
export const DEFAULT_TIDAL_PLAYBACK_PROVIDER: TidalPlaybackProviderPreference = "qobuz-first";

export function isTidalPlaybackProviderPreference(
  value: string | null | undefined,
): value is TidalPlaybackProviderPreference {
  return value === "qobuz-first" || value === "hifi-first";
}

export function getStoredTidalPlaybackProviderPreference(): TidalPlaybackProviderPreference {
  const stored = safeStorageGetItem(TIDAL_PLAYBACK_PROVIDER_STORAGE_KEY);
  return isTidalPlaybackProviderPreference(stored)
    ? stored
    : DEFAULT_TIDAL_PLAYBACK_PROVIDER;
}
