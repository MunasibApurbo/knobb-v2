import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSmoothedPlaybackTime } from "@/hooks/useSmoothedPlaybackTime";

describe("useSmoothedPlaybackTime", () => {
  let mockNow = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    mockNow = 0;
    vi.spyOn(performance, "now").mockImplementation(() => mockNow);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => (
      window.setTimeout(() => {
        mockNow += 16;
        callback(mockNow);
      }, 16)
    ));
    vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
      window.clearTimeout(handle);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("interpolates playback time between coarse engine updates", async () => {
    const { result } = renderHook(() => useSmoothedPlaybackTime({
      currentTime: 10,
      duration: 180,
      isPlaying: true,
      playbackSpeed: 1,
    }));

    expect(result.current).toBe(10);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });

    expect(result.current).toBeGreaterThan(10.1);
    expect(result.current).toBeLessThan(10.3);
  });

  it("snaps immediately when playback jumps to a new seek target", () => {
    const { result, rerender } = renderHook(
      ({ currentTime }) => useSmoothedPlaybackTime({
        currentTime,
        duration: 180,
        isPlaying: true,
        playbackSpeed: 1,
      }),
      {
        initialProps: { currentTime: 20 },
      },
    );

    rerender({ currentTime: 85 });

    expect(result.current).toBe(85);
  });

  it("stops smoothing while playback is paused", async () => {
    const { result } = renderHook(() => useSmoothedPlaybackTime({
      currentTime: 42,
      duration: 180,
      isPlaying: false,
      playbackSpeed: 1,
    }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(240);
    });

    expect(result.current).toBe(42);
  });
});
