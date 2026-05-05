import {
  attemptDynamicImportRecovery,
  clearDynamicImportRecovery,
  isDynamicImportFailure,
  recoverFromForcedSiteReset,
  recoverFromPublishedBuildChange,
  resetKnobbShellRuntime,
} from "@/lib/utils/dynamicImportRecovery";
import {
  API_PRIORITY_STORAGE_KEY,
  INSTANCE_STORAGE_KEY,
  STREAMING_PRIORITY_STORAGE_KEY,
} from "@/lib/api/musicCoreShared";

function createMockWindow(route = "/liked") {
  const sessionStore = new Map<string, string>();
  const localStore = new Map<string, string>();
  const reload = vi.fn();
  const unregister = vi.fn(async () => true);
  const cacheDelete = vi.fn(async () => true);
  const deleteDatabase = vi.fn(() => {
    const request = {} as {
      onblocked?: (() => void) | null;
      onerror?: (() => void) | null;
      onsuccess?: (() => void) | null;
    };

    queueMicrotask(() => {
      request.onsuccess?.();
    });

    return request;
  });

  const sessionStorage = {
    clear: vi.fn(() => {
      sessionStore.clear();
    }),
    getItem: vi.fn((key: string) => sessionStore.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      sessionStore.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      sessionStore.delete(key);
    }),
  };

  const localStorage = {
    clear: vi.fn(() => {
      localStore.clear();
    }),
    getItem: vi.fn((key: string) => localStore.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      localStore.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      localStore.delete(key);
    }),
  };

  return {
    location: {
      pathname: route,
      search: "",
      hash: "",
      hostname: "app.knobb.test",
      reload,
    },
    setTimeout: vi.fn((callback: () => void) => {
      callback();
      return 0;
    }),
    caches: {
      keys: vi.fn(async () => ["knobb-shell-v2", "other-cache"]),
      delete: cacheDelete,
    },
    navigator: {
      serviceWorker: {
        getRegistrations: vi.fn(async () => [{ unregister }]),
      },
    },
    document: {
      cookie: "sb-test-auth=abc; theme=dark",
    },
    indexedDB: {
      databases: vi.fn(async () => [{ name: "nobbb-music-cache" }, { name: "knobb-local-files" }]),
      deleteDatabase,
    },
    localStorage,
    sessionStorage,
    cacheDelete,
    deleteDatabase,
    localStore,
    reload,
    unregister,
  };
}

describe("dynamic import recovery", () => {
  async function flushRecoveryWork() {
    for (let index = 0; index < 8; index += 1) {
      await Promise.resolve();
    }
  }

  it("detects chunk loading failures", () => {
    expect(isDynamicImportFailure(new Error("error loading dynamically imported module: /assets/LikedSongsPage.js"))).toBe(true);
    expect(isDynamicImportFailure(new Error("Importing a module script failed."))).toBe(true);
    expect(isDynamicImportFailure(new Error("Something else"))).toBe(false);
  });

  it("reloads once for a route when a lazy chunk fails", async () => {
    const mockWindow = createMockWindow();

    expect(attemptDynamicImportRecovery(new Error("Failed to fetch dynamically imported module"), mockWindow)).toBe(true);
    await flushRecoveryWork();

    expect(mockWindow.unregister).toHaveBeenCalledTimes(1);
    expect(mockWindow.cacheDelete).toHaveBeenCalledWith("knobb-shell-v2");
    expect(mockWindow.reload).toHaveBeenCalledTimes(1);

    expect(attemptDynamicImportRecovery(new Error("Failed to fetch dynamically imported module"), mockWindow)).toBe(false);
    expect(mockWindow.reload).toHaveBeenCalledTimes(1);
  });

  it("clears the stored recovery marker", async () => {
    const mockWindow = createMockWindow();

    expect(attemptDynamicImportRecovery(new Error("Failed to fetch dynamically imported module"), mockWindow)).toBe(true);
    await flushRecoveryWork();
    clearDynamicImportRecovery(mockWindow);
    expect(attemptDynamicImportRecovery(new Error("Failed to fetch dynamically imported module"), mockWindow)).toBe(true);
    await flushRecoveryWork();
    expect(mockWindow.reload).toHaveBeenCalledTimes(2);
  });

  it("recovers once from bundled React hook mismatches", async () => {
    const mockWindow = createMockWindow("/profile");
    const error = {
      message: "Cannot read properties of null (reading 'useState')",
      stack: "at useState (http://127.0.0.1:4173/node_modules/.vite/deps/chunk-QCHXOAYK.js?v=703d8aa1:1066:29)",
    };

    expect(attemptDynamicImportRecovery(error, mockWindow)).toBe(true);
    await flushRecoveryWork();

    expect(mockWindow.unregister).toHaveBeenCalledTimes(1);
    expect(mockWindow.cacheDelete).toHaveBeenCalledWith("knobb-shell-v2");
    expect(mockWindow.reload).toHaveBeenCalledTimes(1);
  });

  it("can clear shell caches and service workers directly", async () => {
    const mockWindow = createMockWindow("/browse");

    await resetKnobbShellRuntime(mockWindow);

    expect(mockWindow.unregister).toHaveBeenCalledTimes(1);
    expect(mockWindow.cacheDelete).toHaveBeenCalledWith("knobb-shell-v2");
  });

  it("stores the published build id on first boot without forcing a reset", async () => {
    const mockWindow = createMockWindow("/app");

    await expect(recoverFromPublishedBuildChange("https://knobb.test/assets/index-new.js", mockWindow)).resolves.toBe(false);

    expect(mockWindow.localStorage.setItem).toHaveBeenCalledWith(
      "knobb:published-runtime-build",
      "https://knobb.test/assets/index-new.js",
    );
    expect(mockWindow.unregister).not.toHaveBeenCalled();
    expect(mockWindow.reload).not.toHaveBeenCalled();
  });

  it("clears published playback storage and reloads when the build id changes", async () => {
    const mockWindow = createMockWindow("/app");
    mockWindow.localStore.set("knobb:published-runtime-build", "https://knobb.test/assets/index-old.js");
    mockWindow.localStore.set(INSTANCE_STORAGE_KEY, "{\"timestamp\":1}");
    mockWindow.localStore.set(API_PRIORITY_STORAGE_KEY, "[\"https://aether.squid.wtf\"]");
    mockWindow.localStore.set(STREAMING_PRIORITY_STORAGE_KEY, "[\"https://aether.squid.wtf\"]");

    await expect(recoverFromPublishedBuildChange("https://knobb.test/assets/index-new.js", mockWindow)).resolves.toBe(true);

    expect(mockWindow.localStorage.removeItem).toHaveBeenCalledWith(INSTANCE_STORAGE_KEY);
    expect(mockWindow.localStorage.removeItem).toHaveBeenCalledWith(API_PRIORITY_STORAGE_KEY);
    expect(mockWindow.localStorage.removeItem).toHaveBeenCalledWith(STREAMING_PRIORITY_STORAGE_KEY);
    expect(mockWindow.unregister).toHaveBeenCalledTimes(1);
    expect(mockWindow.cacheDelete).toHaveBeenCalledWith("knobb-shell-v2");
    expect(mockWindow.reload).toHaveBeenCalledTimes(1);
  });

  it("forces a one-time full site reset for the configured version", async () => {
    const mockWindow = createMockWindow("/app");
    mockWindow.localStore.set("sb-project-auth-token", "token");
    mockWindow.localStore.set("website-mode", "edgy");
    mockWindow.localStore.set("knobb:published-runtime-build", "old-build");

    await expect(recoverFromForcedSiteReset("2026-04-04-site-reset-1", mockWindow)).resolves.toBe(true);

    expect(mockWindow.localStorage.clear).toHaveBeenCalledTimes(1);
    expect(mockWindow.sessionStorage.clear).toHaveBeenCalledTimes(1);
    expect(mockWindow.deleteDatabase).toHaveBeenCalledWith("nobbb-music-cache");
    expect(mockWindow.deleteDatabase).toHaveBeenCalledWith("knobb-local-files");
    expect(mockWindow.localStorage.setItem).toHaveBeenCalledWith(
      "knobb:forced-site-reset-version",
      "2026-04-04-site-reset-1",
    );
    expect(mockWindow.reload).toHaveBeenCalledTimes(1);
  });
});
