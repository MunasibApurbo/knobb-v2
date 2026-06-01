import {
  API_INSTANCE_POOL,
  API_FALLBACK_INSTANCE_VERSIONS,
  API_PRIORITY_STORAGE_KEY,
  fetchJsonWithTimeout,
  INSTANCE_CACHE_TTL_MS,
  INSTANCE_STORAGE_KEY,
  InstanceDescriptor,
  InstanceType,
  normalizeOrigin,
  QOBUZ_FALLBACK_INSTANCE_VERSIONS,
  QOBUZ_INSTANCE_POOL,
  QOBUZ_PRIORITY_STORAGE_KEY,
  STREAMING_ENDPOINT_GIST_URL,
  storageGet,
  storageSet,
  STREAMING_FALLBACK_INSTANCE_VERSIONS,
  STREAMING_INSTANCE_POOL,
  STREAMING_PRIORITY_STORAGE_KEY,
  UPTIME_URLS,
} from "@/lib/api/musicCoreShared";

function mergeWithFallbackInstances(
  instances: InstanceDescriptor[],
  fallbackUrls: readonly string[],
  fallbackVersion: string,
  versionMap: Record<string, string>,
) {
  const merged = new Map<string, InstanceDescriptor>();

  for (const instance of instances) {
    const normalizedUrl = normalizeOrigin(instance.url) || instance.url;
    if (!normalizedUrl) continue;
    merged.set(normalizedUrl, {
      url: normalizedUrl,
      version: instance.version,
    });
  }

  for (const url of fallbackUrls) {
    if (!merged.has(url)) {
      merged.set(url, { url, version: versionMap[url] || fallbackVersion });
    }
  }

  return Array.from(merged.values());
}

function normalizeInstanceList(instances: Array<string | InstanceDescriptor>) {
  return instances
    .map((instance) => {
      const value = typeof instance === "string" ? instance : instance?.url;
      const url = normalizeOrigin(value) || value;
      if (!url || isBlockedInstanceUrl(url)) {
        return null;
      }
      return {
        url,
        version: typeof instance === "string" ? undefined : instance.version,
      };
    })
    .filter((instance): instance is InstanceDescriptor => Boolean(instance));
}

export class InstanceStore {
  private loadPromise: Promise<Record<InstanceType, InstanceDescriptor[]>> | null = null;
  private currentInstances: Record<InstanceType, InstanceDescriptor[]> = this.normalizePayload(null);

  async getInstances(type: InstanceType) {
    const loaded = await this.loadInstances();
    const priorityKey = getPriorityStorageKey(type);
    const resolved = loaded[type].map((instance) => ({
      ...instance,
      url: normalizeOrigin(instance.url) || instance.url,
    }));
    const fallbackUrls = getFallbackUrls(type);
    const availableUrls = resolved.map((instance) => instance.url);
    const prioritized = this.getPrioritizedUrls(priorityKey, availableUrls, fallbackUrls);
    const byUrl = new Map(resolved.map((instance) => [instance.url, instance]));

    const ordered = prioritized
      .map((url) => byUrl.get(url))
      .filter((instance): instance is InstanceDescriptor => Boolean(instance));
    const remaining = resolved.filter((instance) => !ordered.some((candidate) => candidate.url === instance.url));

    return [...ordered, ...remaining];
  }

  recordWinner(type: InstanceType, url: string) {
    const priorityKey = getPriorityStorageKey(type);
    const normalized = normalizeOrigin(url);
    if (!normalized) return;

    const availableUrls = this.currentInstances[type].map((instance) => normalizeOrigin(instance.url) || instance.url);
    const fallbackUrls = getFallbackUrls(type);
    const current = this.getPrioritizedUrls(priorityKey, availableUrls, fallbackUrls);
    const next = [normalized, ...current.filter((item) => item !== normalized)].slice(0, 15);
    storageSet(priorityKey, JSON.stringify(next));
  }

  async clearCache() {
    this.loadPromise = null;
    this.currentInstances = this.normalizePayload(null);
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(INSTANCE_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  private getPrioritizedUrls(storageKey: string, available: string[], fallback: string[]) {
    const defaultOrder = [...available, ...fallback.filter((item) => !available.includes(item))];
    const stored = storageGet(storageKey);
    if (!stored) return defaultOrder;

    try {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) return defaultOrder;
      const normalized = parsed
        .map((item) => (typeof item === "string" ? normalizeOrigin(item) : null))
        .filter((item): item is string => Boolean(item));
      const preferred = normalized.filter((item) => available.includes(item));
      const remaining = defaultOrder.filter((item) => !preferred.includes(item));
      return [...preferred, ...remaining];
    } catch {
      return defaultOrder;
    }
  }

  private async loadInstances() {
    const cached = this.readCachedInstances();
    if (cached) {
      this.currentInstances = cached.data;
      if (Date.now() - cached.timestamp < INSTANCE_CACHE_TTL_MS) {
        return this.currentInstances;
      }
    }

    if (!this.loadPromise) {
      this.loadPromise = this.refreshInstancesFromUptime()
        .catch(() => this.currentInstances)
        .finally(() => {
          this.loadPromise = null;
        });
    }

    return this.currentInstances;
  }

  private async refreshInstancesFromUptime() {
    const urls = [...UPTIME_URLS].sort(() => Math.random() - 0.5);

    try {
      const payload = await Promise.any(
        [
          ...urls.map(async (url) => {
            const response = await fetchJsonWithTimeout(url, 2500);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
          }),
          (async () => {
            const response = await fetchJsonWithTimeout(STREAMING_ENDPOINT_GIST_URL, 2500);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
          })(),
        ],
      );

      const data = this.normalizePayload(payload);
      this.currentInstances = data;
      storageSet(INSTANCE_STORAGE_KEY, JSON.stringify({ timestamp: Date.now(), data }));
      return data;
    } catch {
      return this.currentInstances;
    }
  }

  private readCachedInstances() {
    const raw = storageGet(INSTANCE_STORAGE_KEY);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      const data = this.normalizePayload((parsed as { data?: unknown }).data);
      const timestamp = Number((parsed as { timestamp?: unknown }).timestamp) || 0;
      return { timestamp, data };
    } catch {
      return null;
    }
  }

  private normalizePayload(payload: unknown): Record<InstanceType, InstanceDescriptor[]> {
    if (
      payload &&
      typeof payload === "object" &&
      "api" in payload &&
      Array.isArray((payload as { api?: unknown[] }).api)
    ) {
      const raw = payload as {
        api: Array<string | InstanceDescriptor>;
        streaming?: Array<string | InstanceDescriptor>;
        qobuz?: Array<string | InstanceDescriptor>;
      };
      const api = normalizeInstanceList(raw.api).filter((instance) =>
        (API_INSTANCE_POOL as readonly string[]).includes(instance.url),
      );
      const streamingSource = Array.isArray(raw.streaming) ? raw.streaming : api;
      const streaming = normalizeInstanceList(streamingSource).filter((instance) =>
        (STREAMING_INSTANCE_POOL as readonly string[]).includes(instance.url),
      );
      const qobuzSource = Array.isArray(raw.qobuz) ? raw.qobuz : [];
      const qobuz = normalizeInstanceList(qobuzSource).filter((instance) =>
        (QOBUZ_INSTANCE_POOL as readonly string[]).includes(instance.url),
      );

      return {
        api: mergeWithFallbackInstances(api, API_INSTANCE_POOL, "2.4", API_FALLBACK_INSTANCE_VERSIONS),
        streaming: mergeWithFallbackInstances(streaming, STREAMING_INSTANCE_POOL, "2.4", STREAMING_FALLBACK_INSTANCE_VERSIONS),
        qobuz: mergeWithFallbackInstances(qobuz, QOBUZ_INSTANCE_POOL, "1.0", QOBUZ_FALLBACK_INSTANCE_VERSIONS),
      };
    }

    if (
      payload &&
      typeof payload === "object" &&
      "streaming" in payload &&
      Array.isArray((payload as { streaming?: unknown[] }).streaming)
    ) {
      const raw = payload as { streaming: Array<string | InstanceDescriptor> };
      const streaming = normalizeInstanceList(raw.streaming).filter((instance) =>
        (STREAMING_INSTANCE_POOL as readonly string[]).includes(instance.url),
      );

      return {
        api: mergeWithFallbackInstances([], API_INSTANCE_POOL, "2.4", API_FALLBACK_INSTANCE_VERSIONS),
        streaming: mergeWithFallbackInstances(streaming, STREAMING_INSTANCE_POOL, "2.4", STREAMING_FALLBACK_INSTANCE_VERSIONS),
        qobuz: mergeWithFallbackInstances([], QOBUZ_INSTANCE_POOL, "1.0", QOBUZ_FALLBACK_INSTANCE_VERSIONS),
      };
    }

    return {
      api: API_INSTANCE_POOL.map((url) => ({ url, version: API_FALLBACK_INSTANCE_VERSIONS[url] || "2.4" })),
      streaming: STREAMING_INSTANCE_POOL.map((url) => ({ url, version: STREAMING_FALLBACK_INSTANCE_VERSIONS[url] || "2.4" })),
      qobuz: QOBUZ_INSTANCE_POOL.map((url) => ({ url, version: QOBUZ_FALLBACK_INSTANCE_VERSIONS[url] || "1.0" })),
    };
  }
}

function getPriorityStorageKey(type: InstanceType) {
  if (type === "qobuz") return QOBUZ_PRIORITY_STORAGE_KEY;
  return type === "streaming" ? STREAMING_PRIORITY_STORAGE_KEY : API_PRIORITY_STORAGE_KEY;
}

function getFallbackUrls(type: InstanceType) {
  if (type === "qobuz") return [...QOBUZ_INSTANCE_POOL];
  return type === "streaming" ? [...STREAMING_INSTANCE_POOL] : [...API_INSTANCE_POOL];
}

function isBlockedInstanceUrl(value: unknown) {
  const url = String(value || "");
  return url.includes("spotisaver.net") || /\.squid\.wtf/i.test(url);
}
