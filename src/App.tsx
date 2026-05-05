import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { NavigationIntentPreloader } from "@/components/navigation/NavigationIntentPreloader";
import { AppBootReadySignal } from "@/components/app/RouteLoadingFallback";
import { applyMetadata, getRouteMetadata } from "@/lib/utils/metadata";
import { readHoverCapablePointer, readTouchCapableDevice } from "@/lib/utils/performanceProfile";
import { APP_HOME_PATH, PUBLIC_HOME_PATH } from "@/lib/navigation/routes";
import { isTouchTabletViewport } from "@/lib/utils/touchTabletViewport";
import InternalApp from "./InternalApp";
const DESKTOP_ONLY_BLOCK_MAX_VIEWPORT_PX = 900;

type DesktopAccessState = "allowed" | "desktop-only";

function readDesktopAccessState(): DesktopAccessState {
  if (typeof window === "undefined") {
    return "allowed";
  }

  const viewportWidth = window.innerWidth || 0;
  const viewportHeight = window.innerHeight || 0;
  const screenWidth = window.screen?.availWidth || window.screen?.width || viewportWidth;
  const screenHeight = window.screen?.availHeight || window.screen?.height || viewportHeight;
  const shortestViewportSide = Math.min(viewportWidth, viewportHeight);
  const coarsePointer = typeof window.matchMedia === "function"
    ? window.matchMedia("(pointer: coarse), (any-pointer: coarse)").matches
    : false;
  const hoverCapablePointer = readHoverCapablePointer();
  const touchCapable = readTouchCapableDevice();
  const touchTabletViewport = isTouchTabletViewport({
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    touchCapable,
    hasHoverCapablePointer: hoverCapablePointer,
  });

  const unsupportedSmallScreenDevice = shortestViewportSide > 0
    && shortestViewportSide <= DESKTOP_ONLY_BLOCK_MAX_VIEWPORT_PX
    && coarsePointer
    && !hoverCapablePointer
    && !touchTabletViewport;

  if (unsupportedSmallScreenDevice) {
    return "desktop-only";
  }

  return "allowed";
}

function useDesktopOnlyAccessBlock() {
  const [accessState, setAccessState] = useState(readDesktopAccessState);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const coarsePointerQuery = typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: coarse), (any-pointer: coarse)")
      : null;
    const hoverCapablePointerQuery = typeof window.matchMedia === "function"
      ? window.matchMedia("(hover: hover) and (pointer: fine)")
      : null;

    const update = () => {
      setAccessState(readDesktopAccessState());
    };

    update();
    window.addEventListener("resize", update);
    coarsePointerQuery?.addEventListener?.("change", update);
    hoverCapablePointerQuery?.addEventListener?.("change", update);

    return () => {
      window.removeEventListener("resize", update);
      coarsePointerQuery?.removeEventListener?.("change", update);
      hoverCapablePointerQuery?.removeEventListener?.("change", update);
    };
  }, []);

  return accessState;
}

function DesktopOnlyNotice() {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-black px-6 py-10 text-white">
      <AppBootReadySignal />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.12),transparent_42%),radial-gradient(circle_at_bottom,rgba(255,255,255,0.08),transparent_38%)]" />
      <div className="relative z-10 w-full max-w-md rounded-[32px] border border-white/12 bg-white/[0.04] p-7 shadow-[0_32px_120px_rgba(0,0,0,0.5)] backdrop-blur-2xl">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-white/52">
          Desktop Version Only
        </p>
        <h1 className="mt-4 text-3xl font-black tracking-[-0.04em] text-white">
          KNOBB is available on desktop only.
        </h1>
        <p className="mt-4 text-sm leading-6 text-white/68">
          This website now runs as a desktop-only experience on unsupported small-screen devices. Open KNOBB in a wider desktop-style window to continue.
        </p>
        <div className="mt-6 rounded-[24px] border border-white/10 bg-black/30 px-4 py-3 text-xs uppercase tracking-[0.18em] text-white/46">
          Small-screen access is currently disabled
        </div>
      </div>
    </div>
  );
}

function RouteMetadataEffect() {
  const location = useLocation();

  useEffect(() => {
    applyMetadata(getRouteMetadata(location.pathname, location.search));
  }, [location.pathname, location.search]);

  return null;
}

const App = () => {
  const desktopAccessState = useDesktopOnlyAccessBlock();

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <NavigationIntentPreloader />
      <RouteMetadataEffect />
      <Routes>
        <Route path={PUBLIC_HOME_PATH} element={<Navigate to={APP_HOME_PATH} replace />} />
        <Route
          path="*"
          element={
            desktopAccessState === "allowed"
              ? <InternalApp />
              : <DesktopOnlyNotice />
          }
        />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
