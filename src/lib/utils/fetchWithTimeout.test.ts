import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_FETCH_TIMEOUT_MS, fetchWithTimeout } from "@/lib/utils/fetchWithTimeout";

describe("fetchWithTimeout", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it("aborts a hanging request and surfaces a timeout error", async () => {
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("The operation was aborted.", "AbortError"));
      });
    })) as typeof fetch;

    const request = fetchWithTimeout("https://example.com");
    const assertion = expect(request).rejects.toThrow(`Supabase request timed out after ${DEFAULT_FETCH_TIMEOUT_MS}ms`);

    await vi.advanceTimersByTimeAsync(DEFAULT_FETCH_TIMEOUT_MS);
    await assertion;
  });

  it("forwards an upstream abort signal", async () => {
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("The operation was aborted.", "AbortError"));
      });
    })) as typeof fetch;

    const controller = new AbortController();
    const request = fetchWithTimeout("https://example.com", { signal: controller.signal });
    const assertion = expect(request).rejects.toThrow(/aborted/i);

    controller.abort();
    await vi.runAllTimersAsync();
    await assertion;
  });
});
