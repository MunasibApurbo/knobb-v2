import { safeStorageGetItem, safeStorageSetItem } from "@/lib/utils/safeStorage";

export const HIFI_HOST_STORAGE_KEY = "hifi_host";
export const HIFI_USERNAME_STORAGE_KEY = "hifi_username";
export const HIFI_PASSWORD_STORAGE_KEY = "hifi_password";
export const DEFAULT_HIFI_HOST = "http://127.0.0.1:8080";

export function normalizeHifiHost(value: string | null | undefined) {
  const trimmed = String(value || "").trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_HIFI_HOST;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function setStoredHifiHost(value: string) {
  safeStorageSetItem(HIFI_HOST_STORAGE_KEY, normalizeHifiHost(value));
}

function normalizeHifiCredential(value: string | null | undefined) {
  return String(value || "").trim();
}

function getBuiltInHifiEnvValue(key: "VITE_HIFI_HOST" | "VITE_HIFI_USERNAME" | "VITE_HIFI_PASSWORD") {
  return normalizeHifiCredential(import.meta.env[key]);
}

export function getBuiltInHifiHost() {
  const configured = getBuiltInHifiEnvValue("VITE_HIFI_HOST");
  if (!configured) return "";
  return normalizeHifiHost(configured);
}

export function hasConfiguredHifiHost() {
  const stored = normalizeHifiCredential(safeStorageGetItem(HIFI_HOST_STORAGE_KEY));
  return Boolean(stored || getBuiltInHifiHost());
}

export function getBuiltInHifiUsername() {
  return getBuiltInHifiEnvValue("VITE_HIFI_USERNAME");
}

export function getBuiltInHifiPassword() {
  return getBuiltInHifiEnvValue("VITE_HIFI_PASSWORD");
}

export function hasBuiltInHifiCredentials() {
  return Boolean(getBuiltInHifiHost() && getBuiltInHifiUsername() && getBuiltInHifiPassword());
}

export function getStoredHifiUsername() {
  if (hasBuiltInHifiCredentials()) return getBuiltInHifiUsername();
  return normalizeHifiCredential(safeStorageGetItem(HIFI_USERNAME_STORAGE_KEY)) || getBuiltInHifiUsername();
}

export function getStoredHifiPassword() {
  if (hasBuiltInHifiCredentials()) return getBuiltInHifiPassword();
  return normalizeHifiCredential(safeStorageGetItem(HIFI_PASSWORD_STORAGE_KEY)) || getBuiltInHifiPassword();
}

export function getStoredHifiHost() {
  if (hasBuiltInHifiCredentials()) return getBuiltInHifiHost();

  const stored = normalizeHifiCredential(safeStorageGetItem(HIFI_HOST_STORAGE_KEY));
  if (stored) return normalizeHifiHost(stored);

  const builtInHost = getBuiltInHifiHost();
  if (builtInHost) return builtInHost;

  return DEFAULT_HIFI_HOST;
}

export function buildHifiRestUrl(path: string, params: Record<string, string | number | boolean | null | undefined>) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(normalizedPath, `${getStoredHifiHost()}/`);
  const username = getStoredHifiUsername();
  const password = getStoredHifiPassword();

  url.searchParams.set("v", "1.16.1");
  url.searchParams.set("c", "Audiofy");
  url.searchParams.set("f", "json");
  if (username) {
    url.searchParams.set("u", username);
  }
  if (password) {
    url.searchParams.set("p", password);
  }

  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    url.searchParams.set(key, String(value));
  }

  return url.toString();
}
