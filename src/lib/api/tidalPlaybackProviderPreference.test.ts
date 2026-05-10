import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_TIDAL_PLAYBACK_PROVIDER,
  getStoredTidalPlaybackProviderPreference,
  TIDAL_PLAYBACK_PROVIDER_STORAGE_KEY,
} from "@/lib/api/tidalPlaybackProviderPreference";
import { safeStorageClear, safeStorageSetItem } from "@/lib/utils/safeStorage";

describe("tidalPlaybackProviderPreference", () => {
  beforeEach(() => {
    safeStorageClear();
  });

  it("returns the saved provider preference when it is valid", () => {
    safeStorageSetItem(TIDAL_PLAYBACK_PROVIDER_STORAGE_KEY, "hifi-first");

    expect(getStoredTidalPlaybackProviderPreference()).toBe("hifi-first");
  });

  it("falls back to the default provider when storage is missing or invalid", () => {
    expect(getStoredTidalPlaybackProviderPreference()).toBe(DEFAULT_TIDAL_PLAYBACK_PROVIDER);

    safeStorageSetItem(TIDAL_PLAYBACK_PROVIDER_STORAGE_KEY, "broken-value");

    expect(getStoredTidalPlaybackProviderPreference()).toBe(DEFAULT_TIDAL_PLAYBACK_PROVIDER);
  });
});
