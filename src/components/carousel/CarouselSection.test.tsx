import { fireEvent, render, screen } from "@testing-library/react";
import { useCarousel } from "@/hooks/ui/useCarousel";

import { CarouselSection } from "@/components/carousel/CarouselSection";
import type { CarouselApi } from "@/hooks/ui/useCarousel";

function createCarouselApi(): CarouselApi {
  return {
    sectionPageIndexes: {},
    draggingSections: {},
    getPageCount: (itemsLength) => Math.max(1, Math.ceil(itemsLength / 2)),
    getCurrentPage: () => 0,
    getSectionPages: <T,>(items: T[]) => [items],
    setSectionPage: vi.fn(),
    moveSectionPage: vi.fn(),
    shouldShowPager: () => false,
    canViewAll: () => false,
    setFrameRef: () => vi.fn(),
    setTrackRef: () => vi.fn(),
    rowStyle: { "--home-row-columns": 2 } as React.CSSProperties,
    cardCount: 2,
    handlePointerDown: vi.fn(),
    handlePointerMove: vi.fn(),
    finishDrag: vi.fn(),
    cancelDrag: vi.fn(),
    handleClickCapture: vi.fn(),
    registerItemCount: vi.fn(),
  };
}

describe("CarouselSection", () => {
  it("renders a plain carousel track so home shelves stay on the native render path", () => {
    const { container } = render(
      <CarouselSection
        items={["one", "two"]}
        sectionKey="recommended"
        carousel={createCarouselApi()}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const track = container.querySelector(".home-section-carousel-track");
    expect(track).not.toHaveAttribute("data-motion-initial");
    expect(track).not.toHaveAttribute("data-motion-animate");
  });

  it("renders every item in an expanded grid without carousel dots", () => {
    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="albums"
        carousel={carousel}
        expanded
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    const track = container.querySelector(".home-section-carousel-track");

    expect(frame).toHaveClass("is-expanded");
    expect(frame).toHaveAttribute("data-expanded", "true");
    expect(frame).not.toHaveAttribute("data-touch-scroll");
    expect(track).toHaveClass("is-expanded");
    expect(track).toHaveStyle({ display: "grid", transform: "none" });
    expect(screen.getByText("six")).toBeInTheDocument();
    expect(container.querySelector(".carousel-dots")).toBeNull();
  });

  it("keeps touch-capable shelves on the clipped carousel layout", () => {
    const originalMatchMedia = window.matchMedia;
    const originalMaxTouchPoints = navigator.maxTouchPoints;
    const carousel = createCarouselApi();

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(pointer: coarse), (any-pointer: coarse)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three"]}
        sectionKey="recommended"
        carousel={carousel}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    const track = container.querySelector(".home-section-carousel-track");

    expect(frame).not.toHaveClass("is-touch-scroll");
    expect(frame).not.toHaveAttribute("data-touch-scroll");
    expect(track).not.toHaveClass("is-touch-scroll");

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: originalMaxTouchPoints,
    });
  });

  it("keeps desktop-class iPad Safari shelves on the clipped carousel layout", () => {
    const originalMatchMedia = window.matchMedia;
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;
    const originalOnTouchStartDescriptor = Object.getOwnPropertyDescriptor(window, "ontouchstart");
    const carousel = createCarouselApi();

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(hover: hover) and (pointer: fine)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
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

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three"]}
        sectionKey="recommended"
        carousel={carousel}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    const track = container.querySelector(".home-section-carousel-track");

    expect(frame).not.toHaveClass("is-touch-scroll");
    expect(frame).not.toHaveAttribute("data-touch-scroll");
    expect(track).not.toHaveClass("is-touch-scroll");

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: originalUserAgent,
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: originalPlatform,
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: originalMaxTouchPoints,
    });
    if (originalOnTouchStartDescriptor) {
      Object.defineProperty(window, "ontouchstart", originalOnTouchStartDescriptor);
    } else {
      delete (window as Window & { ontouchstart?: unknown }).ontouchstart;
    }
  });

  it("enables native horizontal scrolling when scrollMode is forced", () => {
    const carousel = createCarouselApi();

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three"]}
        sectionKey="singles-and-eps"
        carousel={carousel}
        scrollMode="always"
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    const track = container.querySelector(".home-section-carousel-track");

    expect(frame).toHaveClass("is-touch-scroll");
    expect(frame).toHaveAttribute("data-touch-scroll", "true");
    expect(frame).toHaveAttribute("data-native-scroll", "true");
    expect(frame).toHaveAttribute("data-native-wheel-scroll", "true");
    expect(track).toHaveClass("is-touch-scroll");
  });

  it("syncs native horizontal scrolling back into carousel page state", () => {
    vi.useFakeTimers();

    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;
    carousel.getSectionPages = <T,>(items: T[]) => [
      items.slice(0, 2),
      items.slice(2, 4),
      items.slice(4, 6),
    ];

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="videos"
        carousel={carousel}
        scrollMode="always"
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame") as HTMLDivElement | null;
    expect(frame).not.toBeNull();

    Object.defineProperty(frame!, "clientWidth", {
      configurable: true,
      value: 320,
    });
    Object.defineProperty(frame!, "scrollWidth", {
      configurable: true,
      value: 960,
    });
    Object.defineProperty(frame!, "scrollLeft", {
      configurable: true,
      writable: true,
      value: 320,
    });

    fireEvent.scroll(frame!);
    vi.advanceTimersByTime(100);

    expect(carousel.setSectionPage).toHaveBeenCalledWith("videos", 6, 1, true);

    vi.useRealTimers();
  });

  it("wires pointer gestures into carousel paging on the clipped layout", () => {
    const carousel = createCarouselApi();
    const { container } = render(
      <CarouselSection
        items={["one", "two", "three"]}
        sectionKey="videos"
        carousel={carousel}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    expect(frame).not.toBeNull();

    fireEvent.pointerDown(frame!, { button: 0, pointerId: 1, clientX: 320 });
    fireEvent.pointerMove(frame!, { buttons: 1, pointerId: 1, clientX: 140 });
    fireEvent.pointerUp(frame!, { button: 0, pointerId: 1, clientX: 140 });
    fireEvent.click(frame!);

    expect(carousel.handlePointerDown).toHaveBeenCalled();
    expect(carousel.handlePointerMove).toHaveBeenCalled();
    expect(carousel.finishDrag).toHaveBeenCalled();
    expect(carousel.cancelDrag).not.toHaveBeenCalled();
    expect(carousel.handleClickCapture).toHaveBeenCalled();
  });

  it("keeps pointer drag handlers out of native horizontal scroll shelves", () => {
    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="videos"
        carousel={carousel}
        scrollMode="always"
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    expect(frame).not.toBeNull();

    fireEvent.pointerDown(frame!, { button: 0, pointerId: 1, clientX: 320 });
    fireEvent.pointerMove(frame!, { buttons: 1, pointerId: 1, clientX: 140 });
    fireEvent.pointerUp(frame!, { button: 0, pointerId: 1, clientX: 140 });
    fireEvent.pointerCancel(frame!, { pointerId: 1, clientX: 140 });
    fireEvent.click(frame!);

    expect(carousel.handlePointerDown).not.toHaveBeenCalled();
    expect(carousel.handlePointerMove).not.toHaveBeenCalled();
    expect(carousel.finishDrag).not.toHaveBeenCalled();
    expect(carousel.cancelDrag).not.toHaveBeenCalled();
    expect(carousel.handleClickCapture).not.toHaveBeenCalled();
  });

  it("maps wheel scrolling to horizontal paging while the shelf can still advance", () => {
    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;
    carousel.getCurrentPage = () => 1;

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="videos"
        carousel={carousel}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    expect(frame).not.toBeNull();

    fireEvent.wheel(frame!, { deltaY: 48 });

    expect(carousel.setSectionPage).toHaveBeenCalledWith("videos", 6, 2);
  });

  it("lets native horizontal shelves keep wheel gestures for browser scrolling", () => {
    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="videos"
        carousel={carousel}
        scrollMode="always"
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    expect(frame).not.toBeNull();

    fireEvent.wheel(frame!, { deltaY: 48, shiftKey: true });

    expect(carousel.setSectionPage).not.toHaveBeenCalled();
  });

  it("lets vertical scrolling bubble when the shelf is already at its boundary", () => {
    const carousel = createCarouselApi();
    carousel.getPageCount = () => 3;
    carousel.getCurrentPage = () => 2;

    const { container } = render(
      <CarouselSection
        items={["one", "two", "three", "four", "five", "six"]}
        sectionKey="videos"
        carousel={carousel}
        renderItem={(item) => <div key={item}>{item}</div>}
      />,
    );

    const frame = container.querySelector(".home-section-carousel-frame");
    expect(frame).not.toBeNull();

    fireEvent.wheel(frame!, { deltaY: 48 });

    expect(carousel.setSectionPage).not.toHaveBeenCalled();
  });

  it("does not snap back to the previous page during programmatic native scrolling", () => {
    vi.useFakeTimers();

    function NativeScrollHarness() {
      const items = ["one", "two", "three", "four", "five", "six"];
      const carousel = useCarousel(2);
      const currentPage = carousel.getCurrentPage("videos", items.length);

      return (
        <>
          <button
            type="button"
            onClick={() => carousel.moveSectionPage("videos", items.length, 1)}
          >
            Next
          </button>
          <div data-testid="page-index">{currentPage}</div>
          <CarouselSection
            items={items}
            sectionKey="videos"
            carousel={carousel}
            scrollMode="always"
            renderItem={(item) => <div key={item}>{item}</div>}
          />
        </>
      );
    }

    const { container } = render(<NativeScrollHarness />);
    const frame = container.querySelector(".home-section-carousel-frame") as HTMLDivElement | null;

    expect(frame).not.toBeNull();

    Object.defineProperty(frame!, "clientWidth", {
      configurable: true,
      value: 320,
    });
    Object.defineProperty(frame!, "scrollWidth", {
      configurable: true,
      value: 960,
    });
    Object.defineProperty(frame!, "scrollLeft", {
      configurable: true,
      writable: true,
      value: 0,
    });
    Object.defineProperty(frame!, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(frame!, "scrollBy", {
      configurable: true,
      value: vi.fn(),
    });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("page-index")).toHaveTextContent("1");

    frame!.scrollLeft = 96;
    fireEvent.scroll(frame!);
    vi.advanceTimersByTime(100);

    expect(screen.getByTestId("page-index")).toHaveTextContent("1");

    frame!.scrollLeft = 320;
    fireEvent.scroll(frame!);
    vi.advanceTimersByTime(600);

    expect(screen.getByTestId("page-index")).toHaveTextContent("1");

    vi.useRealTimers();
  });
});
