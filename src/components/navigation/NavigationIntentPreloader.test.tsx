import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { NavigationIntentPreloader } from "@/components/navigation/NavigationIntentPreloader";

const navigationIntentMocks = vi.hoisted(() => ({
  preloadHrefRoute: vi.fn(),
  readStartupPerformanceBudget: vi.fn(() => ({
    canPreloadLikelyRoutes: true,
  })),
}));

vi.mock("@/lib/utils/performanceProfile", () => ({
  readStartupPerformanceBudget: () => navigationIntentMocks.readStartupPerformanceBudget(),
}));

vi.mock("@/lib/navigation/routePreload", () => ({
  preloadHrefRoute: (...args: unknown[]) => navigationIntentMocks.preloadHrefRoute(...args),
}));

describe("NavigationIntentPreloader", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/browse");
    navigationIntentMocks.preloadHrefRoute.mockReset();
    navigationIntentMocks.readStartupPerformanceBudget.mockReset();
    navigationIntentMocks.readStartupPerformanceBudget.mockReturnValue({
      canPreloadLikelyRoutes: true,
    });
  });

  it("preloads same-origin link targets on hover, focus and pointer down", () => {
    render(
      <MemoryRouter initialEntries={["/browse"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NavigationIntentPreloader />
        <a href="/browse">Browse</a>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Browse" });
    fireEvent.mouseOver(link);
    fireEvent.focus(link);
    fireEvent.pointerDown(link);

    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledTimes(3);
    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledWith("/browse");
  });

  it("avoids repeated hover preloads for the same anchor", () => {
    render(
      <MemoryRouter initialEntries={["/browse"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NavigationIntentPreloader />
        <a href="/browse">Browse</a>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Browse" });
    fireEvent.mouseOver(link);
    fireEvent.mouseOver(link);

    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledTimes(1);
    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledWith("/browse");
  });

  it("skips hover preloads on constrained startup budgets", () => {
    navigationIntentMocks.readStartupPerformanceBudget.mockReturnValue({
      canPreloadLikelyRoutes: false,
    });

    render(
      <MemoryRouter initialEntries={["/browse"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NavigationIntentPreloader />
        <a href="/browse">Browse</a>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Browse" });
    fireEvent.mouseOver(link);
    fireEvent.pointerDown(link);

    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledTimes(1);
    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledWith("/browse");
  });

  it("preloads root-route links on hover and direct intent", () => {
    window.history.replaceState({}, "", "/");

    render(
      <MemoryRouter initialEntries={["/"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NavigationIntentPreloader />
        <a href="/browse">Browse</a>
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Browse" });
    fireEvent.mouseOver(link);
    fireEvent.pointerDown(link);

    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledTimes(2);
    expect(navigationIntentMocks.preloadHrefRoute).toHaveBeenCalledWith("/browse");
  });

  it("ignores downloads and new-tab links", () => {
    render(
      <MemoryRouter initialEntries={["/browse"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <NavigationIntentPreloader />
        <a href="/browse" download>
          Download
        </a>
        <a href="/search" target="_blank" rel="noreferrer">
          New tab
        </a>
      </MemoryRouter>,
    );

    fireEvent.pointerDown(screen.getByRole("link", { name: "Download" }));
    fireEvent.pointerDown(screen.getByRole("link", { name: "New tab" }));

    expect(navigationIntentMocks.preloadHrefRoute).not.toHaveBeenCalled();
  });
});
