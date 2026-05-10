import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildHifiRestUrl,
  hasConfiguredHifiHost,
  HIFI_HOST_STORAGE_KEY,
  HIFI_PASSWORD_STORAGE_KEY,
  HIFI_USERNAME_STORAGE_KEY,
  normalizeHifiHost,
} from "@/lib/api/hifiPlaybackSettings";
import { safeStorageClear, safeStorageSetItem } from "@/lib/utils/safeStorage";

describe("hifiPlaybackSettings", () => {
  beforeEach(() => {
    safeStorageClear();
    vi.unstubAllEnvs();
  });

  it("normalizes host values and trims trailing slashes", () => {
    expect(normalizeHifiHost("https://demo.example.com///")).toBe("https://demo.example.com");
    expect(normalizeHifiHost("demo.example.com")).toBe("https://demo.example.com");
  });

  it("treats the default localhost fallback as unconfigured until a host is explicitly supplied", () => {
    expect(hasConfiguredHifiHost()).toBe(false);

    safeStorageSetItem(HIFI_HOST_STORAGE_KEY, "https://demo.example.com");

    expect(hasConfiguredHifiHost()).toBe(true);
  });

  it("builds the HiFi stream route without manual credentials", () => {
    safeStorageSetItem(HIFI_HOST_STORAGE_KEY, "https://demo.example.com/");

    const url = buildHifiRestUrl("/rest/stream", { id: 456 });

    expect(url).toBe("https://demo.example.com/rest/stream?v=1.16.1&c=Audiofy&f=json&id=456");
    expect(url).not.toContain("u=");
    expect(url).not.toContain("p=");
  });

  it("builds the HiFi search route with the same automatic path shape", () => {
    safeStorageSetItem(HIFI_HOST_STORAGE_KEY, "https://demo.example.com");

    const url = buildHifiRestUrl("/rest/search3", { query: "e hawa" });

    expect(url).toBe("https://demo.example.com/rest/search3?v=1.16.1&c=Audiofy&f=json&query=e+hawa");
  });

  it("reuses saved HiFi credentials automatically when they already exist", () => {
    safeStorageSetItem(HIFI_HOST_STORAGE_KEY, "https://demo.example.com");
    safeStorageSetItem(HIFI_USERNAME_STORAGE_KEY, "saved-user");
    safeStorageSetItem(HIFI_PASSWORD_STORAGE_KEY, "saved-pass");

    const url = buildHifiRestUrl("/rest/stream", { id: 456 });

    expect(url).toBe("https://demo.example.com/rest/stream?v=1.16.1&c=Audiofy&f=json&u=saved-user&p=saved-pass&id=456");
  });

  it("uses built-in HiFi credentials when the app bundle provides them", () => {
    vi.stubEnv("VITE_HIFI_HOST", "https://builtin.example.com/");
    vi.stubEnv("VITE_HIFI_USERNAME", "builtin-user");
    vi.stubEnv("VITE_HIFI_PASSWORD", "builtin-pass");

    const url = buildHifiRestUrl("/rest/stream", { id: 456 });

    expect(url).toBe("https://builtin.example.com/rest/stream?v=1.16.1&c=Audiofy&f=json&u=builtin-user&p=builtin-pass&id=456");
  });

  it("prefers built-in HiFi credentials over stale browser storage", () => {
    safeStorageSetItem(HIFI_HOST_STORAGE_KEY, "https://stale.example.com");
    safeStorageSetItem(HIFI_USERNAME_STORAGE_KEY, "stale-user");
    safeStorageSetItem(HIFI_PASSWORD_STORAGE_KEY, "stale-pass");
    vi.stubEnv("VITE_HIFI_HOST", "https://builtin.example.com/");
    vi.stubEnv("VITE_HIFI_USERNAME", "builtin-user");
    vi.stubEnv("VITE_HIFI_PASSWORD", "builtin-pass");

    const url = buildHifiRestUrl("/rest/stream", { id: 456 });

    expect(url).toBe("https://builtin.example.com/rest/stream?v=1.16.1&c=Audiofy&f=json&u=builtin-user&p=builtin-pass&id=456");
  });

  it("treats built-in HiFi configuration as available", () => {
    vi.stubEnv("VITE_HIFI_HOST", "https://builtin.example.com/");

    expect(hasConfiguredHifiHost()).toBe(true);
  });
});
