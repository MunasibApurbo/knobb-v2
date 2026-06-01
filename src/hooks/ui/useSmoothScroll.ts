import { useEffect, type RefObject } from "react";

import { MAIN_SCROLL_VIEWPORT_SELECTOR } from "@/hooks/ui/useMainScrollY";

type LenisModule = typeof import("lenis");
type LenisConstructor = LenisModule["default"];
type LenisInstance = InstanceType<LenisConstructor>;

let lenisConstructorPromise: Promise<LenisConstructor> | null = null;

function loadLenisConstructor() {
  if (!lenisConstructorPromise) {
    lenisConstructorPromise = import("lenis")
      .then((module) => module.default)
      .catch((error) => {
        lenisConstructorPromise = null;
        throw error;
      });
  }

  return lenisConstructorPromise;
}

type UseSmoothScrollOptions = {
  contentRef?: RefObject<HTMLElement | null>;
  enabled?: boolean;
  lerp?: number;
  startDelay?: number;
  wheelMultiplier?: number;
  wrapperRef?: RefObject<HTMLElement | null>;
};

function shouldPreventNestedSmoothing(node: HTMLElement, wrapper: HTMLElement) {
  const nestedScrollable = node.closest<HTMLElement>(
    [
      "[data-native-scroll='true']",
      "[data-native-wheel-scroll='true']",
      "[data-radix-scroll-area-viewport]",
      ".overflow-y-auto",
      ".overflow-x-auto",
      ".overflow-auto",
      ".overscroll-contain",
    ].join(", "),
  );

  if (!nestedScrollable || nestedScrollable === wrapper) {
    return false;
  }

  // Only prevent if the nested element actually has scrollable overflow content in either direction
  const style = window.getComputedStyle(nestedScrollable);
  const isScrollableY = nestedScrollable.scrollHeight > nestedScrollable.clientHeight &&
    (style.overflowY === "auto" || style.overflowY === "scroll" || nestedScrollable.getAttribute("data-native-scroll") === "true");
  const isScrollableX = nestedScrollable.scrollWidth > nestedScrollable.clientWidth &&
    (style.overflowX === "auto" || style.overflowX === "scroll" || nestedScrollable.getAttribute("data-native-scroll") === "true");

  return isScrollableY || isScrollableX;
}

type LenisElement = HTMLElement & { __lenis?: LenisInstance };

export function useSmoothScroll({
  contentRef,
  enabled = true,
  lerp = 0.2,
  startDelay = 900,
  wheelMultiplier = 1,
  wrapperRef,
}: UseSmoothScrollOptions) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const wrapper = wrapperRef?.current;
    const content = contentRef?.current;

    if (!wrapper || !content) {
      return;
    }

    let frameId = 0;
    let startTimeout = 0;
    let lenis: LenisInstance | null = null;
    let active = true;

    const startLenis = async () => {
      const Lenis = await loadLenisConstructor();
      if (!active) {
        return;
      }

      lenis = new Lenis({
        wrapper,
        content,
        eventsTarget: wrapper,
        autoRaf: false,
        autoResize: true,
        smoothWheel: true,
        syncTouch: false,
        gestureOrientation: "vertical",
        lerp,
        wheelMultiplier,
        allowNestedScroll: true,
        overscroll: false,
        prevent: (node) => shouldPreventNestedSmoothing(node, wrapper),
      });

      // Expose the Lenis instance on the wrapper DOM element so other components can programmatically trigger scroll resets
      (wrapper as LenisElement).__lenis = lenis;
      document.documentElement.classList.add("lenis");

      lenis.resize();

      if (wrapper.matches(MAIN_SCROLL_VIEWPORT_SELECTOR) && wrapper.scrollTop > 0) {
        lenis.scrollTo(wrapper.scrollTop, { immediate: true, force: true });
      }

      const onFrame = (time: number) => {
        lenis?.raf(time);
        frameId = window.requestAnimationFrame(onFrame);
      };

      frameId = window.requestAnimationFrame(onFrame);
    };

    if (startDelay > 0) {
      startTimeout = window.setTimeout(() => {
        void startLenis();
      }, startDelay);
    } else {
      void startLenis();
    }

    return () => {
      active = false;
      if (startTimeout) {
        window.clearTimeout(startTimeout);
      }
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
      if (wrapper) {
        delete (wrapper as LenisElement).__lenis;
      }
      document.documentElement.classList.remove("lenis");
      lenis?.destroy();
    };
  }, [contentRef, enabled, lerp, startDelay, wheelMultiplier, wrapperRef]);
}
