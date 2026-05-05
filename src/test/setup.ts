import "@testing-library/jest-dom";
import { vi } from "vitest";

class DOMRectMock {
  x: number;

  y: number;

  width: number;

  height: number;

  top: number;

  right: number;

  bottom: number;

  left: number;

  constructor(x = 0, y = 0, width = 0, height = 0) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.top = y;
    this.right = x + width;
    this.bottom = y + height;
    this.left = x;
  }

  static fromRect({
    x = 0,
    y = 0,
    width = 0,
    height = 0,
  }: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  } = {}) {
    return new DOMRectMock(x, y, width, height);
  }

  toJSON() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
      top: this.top,
      right: this.right,
      bottom: this.bottom,
      left: this.left,
    };
  }
}

const DOMRectImplementation = globalThis.DOMRect ?? DOMRectMock;

if (typeof globalThis.DOMRect === "undefined") {
  Object.defineProperty(globalThis, "DOMRect", {
    writable: true,
    value: DOMRectImplementation,
  });
}

if (typeof window.DOMRect === "undefined") {
  Object.defineProperty(window, "DOMRect", {
    writable: true,
    value: DOMRectImplementation,
  });
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

class ResizeObserverMock {
  observe() {}

  unobserve() {}

  disconnect() {}
}

Object.defineProperty(window, "ResizeObserver", {
  writable: true,
  value: ResizeObserverMock,
});

Object.defineProperty(globalThis, "ResizeObserver", {
  writable: true,
  value: ResizeObserverMock,
});

if (typeof globalThis.DOMRect.fromRect !== "function") {
  Object.defineProperty(globalThis.DOMRect, "fromRect", {
    writable: true,
    value: ({
      x = 0,
      y = 0,
      width = 0,
      height = 0,
    }: {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
    } = {}) => new globalThis.DOMRect(x, y, width, height),
  });
}

if (typeof window.DOMRect.fromRect !== "function") {
  Object.defineProperty(window.DOMRect, "fromRect", {
    writable: true,
    value: globalThis.DOMRect.fromRect,
  });
}

if (typeof globalThis.AbortController !== "undefined") {
  Object.defineProperty(window, "AbortController", {
    writable: true,
    value: globalThis.AbortController,
  });
}

if (typeof globalThis.AbortSignal !== "undefined") {
  Object.defineProperty(window, "AbortSignal", {
    writable: true,
    value: globalThis.AbortSignal,
  });
}

Object.defineProperty(HTMLMediaElement.prototype, "load", {
  configurable: true,
  value: vi.fn(),
});

Object.defineProperty(HTMLMediaElement.prototype, "pause", {
  configurable: true,
  value: vi.fn(),
});

Object.defineProperty(HTMLMediaElement.prototype, "play", {
  configurable: true,
  value: vi.fn().mockResolvedValue(undefined),
});
