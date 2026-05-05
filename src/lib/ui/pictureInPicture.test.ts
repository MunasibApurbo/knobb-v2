import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  canUsePictureInPicture,
  isPictureInPictureActive,
  togglePictureInPicture,
} from "@/lib/ui/pictureInPicture";

describe("pictureInPicture", () => {
  let mediaElement: HTMLVideoElement;

  beforeEach(() => {
    mediaElement = document.createElement("video");

    Object.defineProperty(mediaElement, "disablePictureInPicture", {
      configurable: true,
      writable: true,
      value: false,
    });
    Object.defineProperty(mediaElement, "requestPictureInPicture", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(mediaElement, "webkitPresentationMode", {
      configurable: true,
      writable: true,
      value: "inline",
    });
    Object.defineProperty(mediaElement, "webkitSetPresentationMode", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(mediaElement, "webkitSupportsPresentationMode", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(document, "pictureInPictureElement", {
      configurable: true,
      writable: true,
      value: null,
    });
    Object.defineProperty(document, "exitPictureInPicture", {
      configurable: true,
      writable: true,
      value: vi.fn(async () => undefined),
    });
  });

  it("uses the standard picture in picture API when available", async () => {
    const requestPictureInPicture = vi.fn(async () => ({}));
    Object.defineProperty(mediaElement, "requestPictureInPicture", {
      configurable: true,
      writable: true,
      value: requestPictureInPicture,
    });

    expect(canUsePictureInPicture(mediaElement)).toBe(true);
    await expect(togglePictureInPicture(mediaElement)).resolves.toBe(true);
    expect(requestPictureInPicture).toHaveBeenCalledTimes(1);
  });

  it("falls back to WebKit presentation mode picture in picture", async () => {
    const webkitSetPresentationMode = vi.fn((mode: "inline" | "picture-in-picture" | "fullscreen") => {
      Object.defineProperty(mediaElement, "webkitPresentationMode", {
        configurable: true,
        writable: true,
        value: mode,
      });
    });
    Object.defineProperty(mediaElement, "webkitSetPresentationMode", {
      configurable: true,
      writable: true,
      value: webkitSetPresentationMode,
    });
    Object.defineProperty(mediaElement, "webkitSupportsPresentationMode", {
      configurable: true,
      writable: true,
      value: (mode: "inline" | "picture-in-picture" | "fullscreen") => mode === "picture-in-picture",
    });

    expect(canUsePictureInPicture(mediaElement)).toBe(true);
    await expect(togglePictureInPicture(mediaElement)).resolves.toBe(true);
    expect(webkitSetPresentationMode).toHaveBeenCalledWith("picture-in-picture");
    expect(isPictureInPictureActive(mediaElement)).toBe(true);
  });
});
