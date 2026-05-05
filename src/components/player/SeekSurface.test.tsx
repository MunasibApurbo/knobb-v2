import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { SeekSurface } from "@/components/player/SeekSurface";

describe("SeekSurface", () => {
  beforeAll(() => {
    Object.defineProperty(window, "PointerEvent", {
      configurable: true,
      value: MouseEvent,
    });
  });

  it("commits keyboard seeks immediately", () => {
    const onSeek = vi.fn();

    render(
      <SeekSurface
        ariaLabel="Seek playback position"
        currentTime={30}
        duration={100}
        onSeek={onSeek}
      >
        <div>progress</div>
      </SeekSurface>,
    );

    const seekbar = screen.getByRole("slider", { name: /seek playback position/i });
    fireEvent.keyDown(seekbar, { key: "ArrowRight" });

    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(35);
  });

  it("commits the last dragged position when pointer capture is lost after release", () => {
    const onSeek = vi.fn();

    render(
      <SeekSurface
        ariaLabel="Seek playback position"
        currentTime={30}
        duration={100}
        onSeek={onSeek}
      >
        <div>progress</div>
      </SeekSurface>,
    );

    const seekbar = screen.getByRole("slider", { name: /seek playback position/i });
    Object.defineProperty(seekbar, "getBoundingClientRect", {
      configurable: true,
      value: () => ({
        width: 200,
        left: 20,
        right: 220,
        top: 0,
        bottom: 20,
        height: 20,
        x: 20,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    fireEvent.pointerDown(seekbar, {
      pointerId: 1,
      clientX: 40,
      button: 0,
      pointerType: "mouse",
    });
    fireEvent.pointerMove(seekbar, {
      pointerId: 1,
      clientX: 170,
      buttons: 1,
      pointerType: "mouse",
    });
    const LostPointerCaptureEvent = window.PointerEvent ?? MouseEvent;
    fireEvent(
      seekbar,
      new LostPointerCaptureEvent("lostpointercapture", {
        bubbles: true,
        clientX: 170,
        buttons: 0,
      }),
    );

    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(75);
  });
});
