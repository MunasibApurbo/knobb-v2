import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSmoothedPlaybackTime } from "@/hooks/player/useSmoothedPlaybackTime";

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

  it("tracks a live playback source exactly when one is available", async () => {
    let liveTime = 10;

    const { result } = renderHook(() => useSmoothedPlaybackTime({
      currentTime: 10,
      duration: 180,
      isPlaying: true,
      liveTimeSource: () => liveTime,
      playbackSpeed: 1,
    }));

    expect(result.current).toBe(10);

    liveTime = 10.48;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(32);
    });

    expect(result.current).toBeCloseTo(10.48, 2);
  });

  it("skips frame-by-frame smoothing when disabled", async () => {
    const { result } = renderHook(() => useSmoothedPlaybackTime({
      currentTime: 10,
      duration: 180,
      disabled: true,
      isPlaying: true,
      playbackSpeed: 1,
    }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });

    expect(result.current).toBe(10);
  });

  it("uses coarse updates when a low-power interval is provided", async () => {
    let liveTime = 10;

    const { result } = renderHook(() => useSmoothedPlaybackTime({
      currentTime: 10,
      duration: 180,
      isPlaying: true,
      playbackSpeed: 1,
      liveTimeSource: () => liveTime,
      updateIntervalMs: 200,
    }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(64);
    });

    expect(result.current).toBe(10);

    liveTime = 10.22;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });

    expect(result.current).toBeGreaterThan(10.15);
    expect(result.current).toBeLessThan(10.3);
  });
});
