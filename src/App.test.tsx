import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("./InternalApp", () => ({
  default: () => <div>Internal app</div>,
}));

import App from "@/App";

describe("App routing", () => {
  let container: HTMLDivElement;
  let root: Root;
  let previousActEnvironment: boolean | undefined;
  let originalMatchMedia: typeof window.matchMedia | undefined;
  let originalInnerWidth: number;
  let originalInnerHeight: number;
  let originalScreen: Screen;
  let originalNavigatorUserAgent: string;
  let originalNavigatorPlatform: string;
  let originalNavigatorMaxTouchPoints: number;
  let originalOnTouchStartDescriptor: PropertyDescriptor | undefined;

  const setViewport = (width: number, height: number) => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: height,
    });
  };

  const setScreen = (width: number, height: number) => {
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: width,
        width,
        availHeight: height,
        height,
      },
    });
  };

  const installPointerEnvironment = ({
    coarsePointer,
    hoverCapablePointer,
  }: {
    coarsePointer: boolean;
    hoverCapablePointer: boolean;
  }) => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(pointer: coarse), (any-pointer: coarse)"
            ? coarsePointer
            : query === "(hover: hover) and (pointer: fine)"
              ? hoverCapablePointer
              : false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  };

  beforeAll(() => {
    previousActEnvironment = (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterAll(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
  });

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
    originalInnerWidth = window.innerWidth;
    originalInnerHeight = window.innerHeight;
    originalScreen = window.screen;
    originalNavigatorUserAgent = navigator.userAgent;
    originalNavigatorPlatform = navigator.platform;
    originalNavigatorMaxTouchPoints = navigator.maxTouchPoints;
    originalOnTouchStartDescriptor = Object.getOwnPropertyDescriptor(window, "ontouchstart");
    window.history.pushState({}, "", "/");
    setViewport(1440, 960);
    setScreen(1440, 960);
    installPointerEnvironment({
      coarsePointer: false,
      hoverCapablePointer: true,
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: originalInnerHeight,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: originalScreen,
    });
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: originalNavigatorUserAgent,
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: originalNavigatorPlatform,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: originalNavigatorMaxTouchPoints,
    });
    if (originalOnTouchStartDescriptor) {
      Object.defineProperty(window, "ontouchstart", originalOnTouchStartDescriptor);
    } else {
      delete (window as Window & { ontouchstart?: unknown }).ontouchstart;
    }
  });

  it("renders the internal app when /liked is loaded directly", async () => {
    window.history.pushState({}, "", "/liked");

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
  });

  it("redirects the root route to /app and renders the internal app", async () => {
    window.history.pushState({}, "", "/");

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(window.location.pathname).toBe("/app");
    expect(container.textContent).toContain("Internal app");
  });

  it("redirects the root route to /app before showing the desktop-only notice on small coarse-pointer viewports", async () => {
    window.history.pushState({}, "", "/");
    setViewport(430, 932);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(window.location.pathname).toBe("/app");
    expect(container.textContent).toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("redirects the root route to /app for iPad-sized touch viewports", async () => {
    window.history.pushState({}, "", "/");
    setViewport(820, 1180);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(window.location.pathname).toBe("/app");
    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("shows a desktop-only notice on small coarse-pointer viewports", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(430, 932);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Desktop Version Only");
    expect(container.textContent).toContain("This website now runs as a desktop-only experience on unsupported small-screen devices.");
    expect(container.textContent).not.toContain("Internal app");
  });

  it("allows landscape iPad-sized viewports into the desktop app", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(1024, 768);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
  });

  it("allows portrait tablet-sized coarse-pointer viewports into the desktop app", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(820, 1180);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("allows iPad mini portrait-sized coarse-pointer viewports into the desktop app", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(744, 1133);
    setScreen(744, 1133);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("allows 11-inch iPad portrait viewports when browser chrome reduces the viewport width", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(694, 1112);
    setScreen(834, 1194);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("allows 11-inch iPad portrait viewports when Safari chrome trims the viewport more aggressively", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(620, 1112);
    setScreen(834, 1194);
    installPointerEnvironment({
      coarsePointer: true,
      hoverCapablePointer: false,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("allows desktop-class iPad Safari viewports when touch is exposed through WebKit touch events", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(580, 1112);
    setScreen(834, 1194);
    installPointerEnvironment({
      coarsePointer: false,
      hoverCapablePointer: true,
    });
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "MacIntel",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 0,
    });
    Object.defineProperty(window, "ontouchstart", {
      configurable: true,
      value: vi.fn(),
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Desktop Version Only");
    expect(container.textContent).not.toContain("Window Too Small");
  });

  it("allows narrow desktop windows to keep rendering the app", async () => {
    window.history.pushState({}, "", "/liked");
    setViewport(820, 900);
    installPointerEnvironment({
      coarsePointer: false,
      hoverCapablePointer: true,
    });

    await act(async () => {
      root.render(<App />);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Internal app");
    expect(container.textContent).not.toContain("Window Too Small");
    expect(container.textContent).not.toContain("Expand the window to keep using KNOBB.");
  });
});
