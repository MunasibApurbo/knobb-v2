import {
  API_PRIORITY_STORAGE_KEY,
  INSTANCE_STORAGE_KEY,
  STREAMING_PRIORITY_STORAGE_KEY,
} from "@/lib/api/musicCoreShared";

const RECOVERY_STORAGE_KEY = "knobb:dynamic-import-recovery";
const SHELL_CACHE_PREFIX = "knobb-shell-";
const RUNTIME_BUILD_STORAGE_KEY = "knobb:published-runtime-build";
const FORCED_SITE_RESET_VERSION_STORAGE_KEY = "knobb:forced-site-reset-version";
const PUBLISHED_RUNTIME_STORAGE_KEYS = [
  INSTANCE_STORAGE_KEY,
  API_PRIORITY_STORAGE_KEY,
  STREAMING_PRIORITY_STORAGE_KEY,
] as const;
const FORCED_SITE_RESET_DATABASES = [
  "nobbb-music-cache",
  "knobb-local-files",
] as const;

type RecoveryServiceWorkerRegistration = {
  unregister?: () => Promise<boolean> | boolean;
};

type RecoveryLocation = Pick<Location, "pathname" | "search" | "hash" | "hostname" | "reload">;

type RecoveryNavigator = {
  serviceWorker?: {
    getRegistrations?: () => Promise<readonly RecoveryServiceWorkerRegistration[]>;
  };
};

type RecoveryCacheStorage = {
  keys?: () => Promise<string[]>;
  delete?: (key: string) => Promise<boolean> | boolean;
};

type RecoveryIndexedDbRequest = {
  onblocked?: (() => void) | null;
  onerror?: (() => void) | null;
  onsuccess?: (() => void) | null;
};

type RecoveryDocument = {
  cookie: string;
};

type RecoveryIndexedDbFactory = {
  databases?: () => Promise<Array<{ name?: string }>>;
  deleteDatabase?: (name: string) => RecoveryIndexedDbRequest;
};

type RecoveryWindow = {
  document?: RecoveryDocument;
  indexedDB?: RecoveryIndexedDbFactory;
  location: RecoveryLocation;
  setTimeout: (callback: () => void, delay?: number) => number;
  caches?: RecoveryCacheStorage;
  localStorage?: Pick<Storage, "clear" | "getItem" | "setItem" | "removeItem">;
  navigator?: RecoveryNavigator;
  sessionStorage?: Pick<Storage, "clear" | "getItem" | "setItem" | "removeItem">;
};

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return String(error ?? "");
}

function getErrorStack(error: unknown) {
  if (error instanceof Error) return error.stack ?? "";
  if (error && typeof error === "object" && "stack" in error && typeof error.stack === "string") {
    return error.stack;
  }
  return "";
}

function getRouteKey(targetWindow: RecoveryWindow) {
  const { pathname, search, hash } = targetWindow.location;
  return `${pathname}${search}${hash}`;
}

function safeGetMarker(targetWindow: RecoveryWindow) {
  try {
    return targetWindow.sessionStorage?.getItem(RECOVERY_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function safeSetMarker(targetWindow: RecoveryWindow, routeKey: string) {
  try {
    targetWindow.sessionStorage?.setItem(RECOVERY_STORAGE_KEY, routeKey);
  } catch {
    // Ignore storage failures.
  }
}

function safeGetStoredBuildId(targetWindow: RecoveryWindow) {
  try {
    return targetWindow.localStorage?.getItem(RUNTIME_BUILD_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function safeSetStoredBuildId(targetWindow: RecoveryWindow, buildId: string) {
  try {
    targetWindow.localStorage?.setItem(RUNTIME_BUILD_STORAGE_KEY, buildId);
  } catch {
    // Ignore storage failures.
  }
}

function safeGetForcedResetVersion(targetWindow: RecoveryWindow) {
  try {
    return targetWindow.localStorage?.getItem(FORCED_SITE_RESET_VERSION_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function safeSetForcedResetVersion(targetWindow: RecoveryWindow, version: string) {
  try {
    targetWindow.localStorage?.setItem(FORCED_SITE_RESET_VERSION_STORAGE_KEY, version);
  } catch {
    // Ignore storage failures.
  }
}

function clearPublishedRuntimeStorage(targetWindow: RecoveryWindow) {
  for (const key of PUBLISHED_RUNTIME_STORAGE_KEYS) {
    try {
      targetWindow.localStorage?.removeItem(key);
    } catch {
      // Ignore storage cleanup failures.
    }
  }

  clearDynamicImportRecovery(targetWindow);
}

function getCookieDomains(hostname: string) {
  const normalizedHostname = hostname.trim().toLowerCase();
  if (!normalizedHostname || normalizedHostname === "localhost" || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(normalizedHostname)) {
    return [null];
  }

  const domains = new Set<string | null>([null, normalizedHostname, `.${normalizedHostname}`]);
  const segments = normalizedHostname.split(".").filter(Boolean);
  for (let index = 1; index < segments.length - 1; index += 1) {
    const suffix = segments.slice(index).join(".");
    domains.add(suffix);
    domains.add(`.${suffix}`);
  }

  return Array.from(domains);
}

function clearDocumentCookies(targetWindow: RecoveryWindow) {
  const rawCookie = targetWindow.document?.cookie ?? "";
  if (!rawCookie.trim()) {
    return;
  }

  const cookieNames = rawCookie
    .split(";")
    .map((entry) => entry.split("=")[0]?.trim())
    .filter(Boolean);
  const domains = getCookieDomains(targetWindow.location.hostname);

  for (const name of cookieNames) {
    const encodedName = encodeURIComponent(name);
    for (const domain of domains) {
      const domainSegment = domain ? `; domain=${domain}` : "";
      try {
        targetWindow.document!.cookie =
          `${encodedName}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; path=/${domainSegment}`;
      } catch {
        // Ignore cookie cleanup failures.
      }
    }
  }
}

async function clearAllCacheStorage(targetWindow: RecoveryWindow) {
  try {
    const cacheKeys = await targetWindow.caches?.keys?.();
    if (cacheKeys?.length) {
      await Promise.allSettled(cacheKeys.map((key) => targetWindow.caches?.delete?.(key)));
    }
  } catch {
    // Ignore cache cleanup failures.
  }
}

async function deleteIndexedDbDatabase(targetWindow: RecoveryWindow, name: string) {
  const request = targetWindow.indexedDB?.deleteDatabase?.(name);
  if (!request) {
    return;
  }

  await new Promise<void>((resolve) => {
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

async function clearIndexedDbStorage(targetWindow: RecoveryWindow) {
  const names = new Set<string>(FORCED_SITE_RESET_DATABASES);

  try {
    const databases = await targetWindow.indexedDB?.databases?.();
    for (const entry of databases || []) {
      if (typeof entry?.name === "string" && entry.name) {
        names.add(entry.name);
      }
    }
  } catch {
    // Ignore IndexedDB enumeration failures and fall back to known names.
  }

  await Promise.allSettled(Array.from(names).map((name) => deleteIndexedDbDatabase(targetWindow, name)));
}

async function clearForcedSiteData(targetWindow: RecoveryWindow) {
  try {
    targetWindow.localStorage?.clear?.();
  } catch {
    // Ignore storage cleanup failures.
  }

  try {
    targetWindow.sessionStorage?.clear?.();
  } catch {
    // Ignore storage cleanup failures.
  }

  clearDocumentCookies(targetWindow);
  await clearIndexedDbStorage(targetWindow);
  await clearAllCacheStorage(targetWindow);
  await resetKnobbShellRuntime(targetWindow);
  clearDynamicImportRecovery(targetWindow);
}

export function clearDynamicImportRecovery(targetWindow: RecoveryWindow | undefined = typeof window !== "undefined" ? window : undefined) {
  if (!targetWindow) return;

  try {
    targetWindow.sessionStorage?.removeItem(RECOVERY_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function isDynamicImportFailure(error: unknown) {
  const message = getErrorMessage(error).toLowerCase();
  return (
    message.includes("error loading dynamically imported module") ||
    message.includes("failed to fetch dynamically imported module") ||
    message.includes("importing a module script failed")
  );
}

function isBundledAssetMismatchFailure(error: unknown) {
  const message = getErrorMessage(error).toLowerCase();
  const stack = getErrorStack(error).toLowerCase();
  const combined = `${message}\n${stack}`;
  const hasHookMismatch =
    combined.includes("invalid hook call") ||
    /cannot read properties of null \(reading 'use[a-z]+'\)/.test(combined);
  const hasBundledStack =
    combined.includes("/node_modules/.vite/deps/") ||
    /\/assets\/[^)\s]+\.js/.test(combined);

  return hasHookMismatch && hasBundledStack;
}

export async function resetKnobbShellRuntime(
  targetWindow: RecoveryWindow | undefined = typeof window !== "undefined" ? window : undefined,
) {
  if (!targetWindow) return;

  try {
    const registrations = await targetWindow.navigator?.serviceWorker?.getRegistrations?.();
    if (registrations?.length) {
      await Promise.allSettled(registrations.map((registration) => registration.unregister?.()));
    }
  } catch {
    // Ignore service worker cleanup failures.
  }

  try {
    const cacheKeys = await targetWindow.caches?.keys?.();
    if (cacheKeys?.length) {
      await Promise.allSettled(
        cacheKeys
          .filter((key) => key.startsWith(SHELL_CACHE_PREFIX))
          .map((key) => targetWindow.caches?.delete?.(key)),
      );
    }
  } catch {
    // Ignore cache cleanup failures.
  }
}

export async function recoverFromPublishedBuildChange(
  buildId: string,
  targetWindow: RecoveryWindow | undefined = typeof window !== "undefined" ? window : undefined,
) {
  const normalizedBuildId = buildId.trim();
  if (!targetWindow || !normalizedBuildId) {
    return false;
  }

  const previousBuildId = safeGetStoredBuildId(targetWindow);
  if (previousBuildId === normalizedBuildId) {
    return false;
  }

  safeSetStoredBuildId(targetWindow, normalizedBuildId);
  if (!previousBuildId) {
    return false;
  }

  clearPublishedRuntimeStorage(targetWindow);
  await resetKnobbShellRuntime(targetWindow);
  targetWindow.location.reload();
  return true;
}

export async function recoverFromForcedSiteReset(
  resetVersion: string,
  targetWindow: RecoveryWindow | undefined = typeof window !== "undefined" ? window : undefined,
) {
  const normalizedVersion = resetVersion.trim();
  if (!targetWindow || !normalizedVersion) {
    return false;
  }

  if (safeGetForcedResetVersion(targetWindow) === normalizedVersion) {
    return false;
  }

  await clearForcedSiteData(targetWindow);
  safeSetForcedResetVersion(targetWindow, normalizedVersion);
  targetWindow.location.reload();
  return true;
}

export function attemptDynamicImportRecovery(
  error: unknown,
  targetWindow: RecoveryWindow | undefined = typeof window !== "undefined" ? window : undefined,
) {
  if (!targetWindow || (!isDynamicImportFailure(error) && !isBundledAssetMismatchFailure(error))) {
    return false;
  }

  const routeKey = getRouteKey(targetWindow);
  if (safeGetMarker(targetWindow) === routeKey) {
    return false;
  }

  safeSetMarker(targetWindow, routeKey);
  targetWindow.setTimeout(() => {
    void resetKnobbShellRuntime(targetWindow).finally(() => {
      targetWindow.location.reload();
    });
  }, 0);
  return true;
}
