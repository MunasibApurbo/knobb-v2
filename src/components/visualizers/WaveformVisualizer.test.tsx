import { render } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { WaveformVisualizer } from "@/components/visualizers/WaveformVisualizer";

const getFrequencyData = vi.fn(() => new Uint8Array(0));

vi.mock("@/lib/audio/audioEngine", () => ({
  getAudioEngine: () => ({
    getFrequencyData,
  }),
}));

describe("WaveformVisualizer", () => {
  let mockNow = 0;
  let fillRect: ReturnType<typeof vi.fn>;

  beforeAll(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 200,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, "clientHeight", {
      configurable: true,
      get: () => 40,
    });
  });

  beforeEach(() => {
    vi.useFakeTimers();
    mockNow = 0;
    fillRect = vi.fn();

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

    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => ({
        clearRect: vi.fn(),
        fillRect,
        beginPath: vi.fn(),
        roundRect: vi.fn(),
        fill: vi.fn(),
        setTransform: vi.fn(),
        fillStyle: "",
        shadowBlur: 0,
        shadowColor: "",
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("does not drift the progress marker ahead of the provided playback time", async () => {
    render(
      <WaveformVisualizer
        currentTime={50}
        duration={100}
        isPlaying={true}
        trackId="track-1"
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(220);
    });

    const markerCalls = fillRect.mock.calls.filter(([, y, width, height]) => y === 0 && width === 2 && height === 40);
    expect(markerCalls.length).toBeGreaterThan(0);

    const [markerX] = markerCalls.at(-1) ?? [];
    expect(markerX).toBeGreaterThan(99);
    expect(markerX).toBeLessThan(100);
  });
});
