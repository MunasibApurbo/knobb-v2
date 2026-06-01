import { usePlayer } from "@/contexts/PlayerContext";
import { SidebarContext } from "@/contexts/SidebarContext";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { useKeyboardShortcuts } from "@/hooks/ui/useKeyboardShortcuts";
import { useSmoothScroll } from "@/hooks/ui/useSmoothScroll";
import { usePlayHistoryRecorder } from "@/hooks/library/usePlayHistoryRecorder";
import { useEmbedMode } from "@/hooks/ui/useEmbedMode";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { TrackSelectionShortcutsProvider } from "@/contexts/TrackSelectionShortcutsContext";
import { AuthContext } from "@/contexts/AuthContext";
import { useSettings } from "@/contexts/SettingsContext";
import { lazy, Suspense, startTransition, useState, useCallback, useEffect, useRef, useContext, type CSSProperties } from "react";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import { preloadFullScreenPlayerModule } from "@/components/fullscreen-player/preload";
import { LayoutDesktopShell } from "@/components/layout/LayoutDesktopShell";
import { scheduleBackgroundTask, useDeferredMount, useTouchCapableDevice } from "@/lib/utils/performanceProfile";
import { isTouchTabletViewport as isTouchTabletViewportWidthClass } from "@/lib/utils/touchTabletViewport";

const LAST_ROUTE_KEY = "last-route";
const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";
const APP_REFERENCE_WIDTH_PX = 1920;
const APP_REFERENCE_HEIGHT_PX = 1080;
const FULL_WIDTH_VIEWPORT_FLOOR_PX = APP_REFERENCE_WIDTH_PX * 0.9;
const SHORT_DISPLAY_HEIGHT_FLOOR_PX = 720;
const VERY_SHORT_DISPLAY_HEIGHT_FLOOR_PX = 620;
const MIN_APP_UI_SCALE = 0.44;
const MAX_APP_UI_SCALE = 2;
const COLLAPSED_SIDEBAR_WIDTH_PX = 84;
const MIN_RIGHT_PANEL_MAIN_WIDTH_PX = 460;
const TOUCH_EDGE_GESTURE_TRIGGER_PX = 64;
const TOUCH_EDGE_GESTURE_START_ZONE_PX = 132;
const TOUCH_EDGE_GESTURE_LOCK_PX = 18;
const TOUCH_EDGE_GESTURE_COMMIT_PX = 84;
const TOUCH_TABLET_REFERENCE_WIDTH_PX = 1366;
const TOUCH_TABLET_REFERENCE_HEIGHT_PX = 1024;
const TOUCH_TABLET_LANDSCAPE_MIN_UI_SCALE = 0.72;
const TOUCH_TABLET_PORTRAIT_MIN_UI_SCALE = 0.6;
const TOUCH_TABLET_PORTRAIT_DENSE_MIN_UI_SCALE = 0.64;
const TOUCH_TABLET_PORTRAIT_COMFORTABLE_MIN_UI_SCALE = 0.68;
const TOUCH_TABLET_PORTRAIT_COMFORTABLE_VIEWPORT_WIDTH_PX = 760;
const TOUCH_TABLET_PORTRAIT_DENSE_VIEWPORT_WIDTH_PX = 640;
const TOUCH_TABLET_PORTRAIT_COMPRESSED_VIEWPORT_WIDTH_PX = 600;
const COMPRESSED_SIDEBAR_WIDTH_PX = APP_REFERENCE_WIDTH_PX * 0.14;
const TIGHT_SIDEBAR_WIDTH_PX = APP_REFERENCE_WIDTH_PX * 0.16;
const COMFORTABLE_SIDEBAR_WIDTH_PX = APP_REFERENCE_WIDTH_PX * 0.18;
const HALF_WINDOW_RATIO_THRESHOLD = 0.62;
const QUARTER_WINDOW_RATIO_THRESHOLD = 0.36;
const DeferredAppDiagnosticsInbox = lazy(async () => {
  const module = await import("@/components/diagnostics/AppDiagnosticsInbox");
  return { default: module.AppDiagnosticsInbox };
});
const DeferredBottomPlayer = lazy(async () => {
  const module = await import("@/components/shell/BottomPlayer");
  return { default: module.BottomPlayer };
});
const DeferredFullScreenPlayer = lazy(async () => {
  const module = await preloadFullScreenPlayerModule();
  return { default: module.FullScreenPlayer };
});

function FullScreenPlayerFallback() {
  return null;
}

function readStoredBoolean(key: string, fallback = false) {
  if (typeof window === "undefined") return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === "true";
  } catch {
    return fallback;
  }
}

function readStoredRoute() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_ROUTE_KEY);
  } catch {
    return null;
  }
}

function writeStoredValue(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage failures.
  }
}

function LayoutShortcutBindings() {
  useKeyboardShortcuts();
  usePlayHistoryRecorder();
  return null;
}

function getScreenWidth() {
  if (typeof window === "undefined") return 1600;

  const candidate = window.screen?.availWidth || window.screen?.width || window.innerWidth;
  return Number.isFinite(candidate) && candidate > 0 ? candidate : window.innerWidth;
}

function getScreenHeight() {
  if (typeof window === "undefined") return 900;

  const candidate = window.screen?.availHeight || window.screen?.height || window.innerHeight;
  return Number.isFinite(candidate) && candidate > 0 ? candidate : window.innerHeight;
}

function readShellViewportMetrics() {
  return {
    viewportWidth: typeof window === "undefined" ? 1600 : window.innerWidth,
    viewportHeight: typeof window === "undefined" ? 900 : window.innerHeight,
    screenWidth: getScreenWidth(),
    screenHeight: getScreenHeight(),
  };
}

function getShellWidthMode(viewportWidth: number, screenWidth: number) {
  const safeViewportWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1600;
  if (safeViewportWidth >= FULL_WIDTH_VIEWPORT_FLOOR_PX) return "full";

  const safeScreenWidth = Number.isFinite(screenWidth) && screenWidth > 0
    ? Math.max(screenWidth, safeViewportWidth)
    : safeViewportWidth;
  const windowRatio = safeViewportWidth / safeScreenWidth;

  if (windowRatio <= QUARTER_WINDOW_RATIO_THRESHOLD) return "quarter";
  if (windowRatio <= HALF_WINDOW_RATIO_THRESHOLD) return "half";
  return "full";
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getDesktopAppUiScale(
  viewportWidth: number,
  viewportHeight: number,
) {
  const safeViewportWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : APP_REFERENCE_WIDTH_PX;
  const safeViewportHeight = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : APP_REFERENCE_HEIGHT_PX;

  const rawScale = Math.min(
    safeViewportWidth / APP_REFERENCE_WIDTH_PX,
    safeViewportHeight / APP_REFERENCE_HEIGHT_PX,
  );

  return clampNumber(rawScale, MIN_APP_UI_SCALE, MAX_APP_UI_SCALE);
}

function getTouchTabletUiScale(
  viewportWidth: number,
  viewportHeight: number,
) {
  const safeViewportWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : TOUCH_TABLET_REFERENCE_WIDTH_PX;
  const safeViewportHeight = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : TOUCH_TABLET_REFERENCE_HEIGHT_PX;
  const landscape = safeViewportWidth > safeViewportHeight;
  const rawScale = Math.min(
    safeViewportWidth / TOUCH_TABLET_REFERENCE_WIDTH_PX,
    safeViewportHeight / TOUCH_TABLET_REFERENCE_HEIGHT_PX,
  );

  if (landscape) {
    return clampNumber(
      Math.max(rawScale, TOUCH_TABLET_LANDSCAPE_MIN_UI_SCALE),
      TOUCH_TABLET_LANDSCAPE_MIN_UI_SCALE,
      MAX_APP_UI_SCALE,
    );
  }

  const portraitFloor = safeViewportWidth >= TOUCH_TABLET_PORTRAIT_COMFORTABLE_VIEWPORT_WIDTH_PX
    ? TOUCH_TABLET_PORTRAIT_COMFORTABLE_MIN_UI_SCALE
    : safeViewportWidth >= TOUCH_TABLET_PORTRAIT_DENSE_VIEWPORT_WIDTH_PX
      ? TOUCH_TABLET_PORTRAIT_DENSE_MIN_UI_SCALE
      : TOUCH_TABLET_PORTRAIT_MIN_UI_SCALE;

  return clampNumber(
    Math.max(rawScale, portraitFloor),
    TOUCH_TABLET_PORTRAIT_MIN_UI_SCALE,
    MAX_APP_UI_SCALE,
  );
}

const scrollPositions = new Map<string, number>();

export function Layout({ children }: React.PropsWithChildren) {
  const {
    currentTrack,
    hasPlaybackStarted,
    isFullScreen,
    openRightPanel,
    rightPanelTab,
    setRightPanelOpen,
    showRightPanel,
  } = usePlayer();
  const user = useContext(AuthContext)?.user ?? null;
  const { showSidebar, libraryOpenState = "expanded" } = useSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const isEmbedMode = useEmbedMode();
  const isTouchCapableDevice = useTouchCapableDevice();
  const {
    motionEnabled,
    allowShellAmbientMotion,
    allowShellDepthMotion,
    lowEndDevice,
    hasHoverCapablePointer,
  } = useMotionPreferences();
  const deferredUtilityChromeReady = useDeferredMount(1400);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readStoredBoolean(SIDEBAR_COLLAPSED_KEY, libraryOpenState === "collapsed"));
  const [compactSidebarExpanded, setCompactSidebarExpanded] = useState(false);
  const [panelGroupVersion, setPanelGroupVersion] = useState(0);
  const [isSidebarDragging, setIsSidebarDragging] = useState(false);
  const [isRightPanelDragging, setIsRightPanelDragging] = useState(false);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(
    () => !showRightPanel,
  );
  const sidebarPanelRef = useRef<ImperativePanelHandle>(null);
  const rightPanelRef = useRef<ImperativePanelHandle>(null);
  const sidebarSyncActionRef = useRef<"idle" | "sync-expand" | "sync-collapse">("idle");
  const rightPanelSyncActionRef = useRef<"idle" | "sync-expand" | "sync-collapse">("idle");
  const sidebarExpandedSizeRef = useRef(0);
  const rightPanelExpandedSizeRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLElement>(null);
  const bottomPlayerDockRef = useRef<HTMLDivElement>(null);
  const touchTabletRightPanelAutoOpenedRef = useRef(false);
  const hasRestoredRouteRef = useRef(false);
  const shellDragActiveRef = useRef(false);
  const touchShellGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    locked: boolean;
    target: "sidebar-open" | "sidebar-close" | "right-panel-open" | "right-panel-close";
  } | null>(null);
  const [viewportMetrics, setViewportMetrics] = useState(readShellViewportMetrics);
  const [shouldRenderFullScreenPlayer, setShouldRenderFullScreenPlayer] = useState(isFullScreen);
  const [desktopPlayerDockHeight, setDesktopPlayerDockHeight] = useState<number | null>(null);
  const {
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
  } = viewportMetrics;
  const panelSizeFromPx = useCallback(
    (px: number) => (px / Math.max(viewportWidth, 1)) * 100,
    [viewportWidth],
  );

  const shellWidthMode = getShellWidthMode(viewportWidth, screenWidth);
  const isTouchTabletViewport = isTouchTabletViewportWidthClass({
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    touchCapable: isTouchCapableDevice,
    hasHoverCapablePointer,
  });
  const isTouchTabletLandscape = isTouchTabletViewport && viewportWidth > viewportHeight;
  const isTouchTabletPortrait = isTouchTabletViewport && !isTouchTabletLandscape;
  const effectiveShellWidthMode = shellWidthMode;
  const appUiScale = isTouchTabletViewport
    ? getTouchTabletUiScale(viewportWidth, viewportHeight)
    : getDesktopAppUiScale(viewportWidth, viewportHeight);
  const normalizedViewportWidth = viewportWidth / appUiScale;
  const normalizedViewportHeight = viewportHeight / appUiScale;
  const isNarrowHoverDesktopWindow = hasHoverCapablePointer && viewportWidth < 900;
  const isHalfWidthShell = effectiveShellWidthMode === "half" || effectiveShellWidthMode === "quarter";
  const isQuarterWidthShell = effectiveShellWidthMode === "quarter";
  const desktopClassWidth = normalizedViewportWidth;
  const desktopClassHeight = normalizedViewportHeight;
  const isShortDesktop = isNarrowHoverDesktopWindow
    ? viewportHeight < 700
    : effectiveShellWidthMode === "full"
      ? desktopClassHeight < 700
    : normalizedViewportHeight < 940 || screenHeight < SHORT_DISPLAY_HEIGHT_FLOOR_PX;
  const isVeryShortDesktop = isNarrowHoverDesktopWindow
    ? viewportHeight < 620
    : effectiveShellWidthMode === "full"
      ? desktopClassHeight < 620
    : normalizedViewportHeight < 860 || screenHeight < VERY_SHORT_DISPLAY_HEIGHT_FLOOR_PX;
  const isCompactDesktop = isTouchTabletLandscape
    ? false
    : isTouchTabletPortrait
      ? viewportWidth < TOUCH_TABLET_PORTRAIT_COMFORTABLE_VIEWPORT_WIDTH_PX
      : isNarrowHoverDesktopWindow
        ? viewportWidth < 760 || viewportHeight < 720
        : effectiveShellWidthMode === "full"
          ? desktopClassWidth < 1440 || desktopClassHeight < 760
          : normalizedViewportWidth < 1500 || isShortDesktop || isHalfWidthShell;
  const isDenseDesktop = isTouchTabletLandscape
    ? false
    : isTouchTabletPortrait
      ? viewportWidth < TOUCH_TABLET_PORTRAIT_DENSE_VIEWPORT_WIDTH_PX
      : isNarrowHoverDesktopWindow
        ? viewportWidth < 700 || viewportHeight < 660
        : effectiveShellWidthMode === "full"
          ? desktopClassWidth < 1240 || desktopClassHeight < 700
          : normalizedViewportWidth < 1440 || normalizedViewportHeight < 900 || isHalfWidthShell;
  const isTightDesktop = isTouchTabletLandscape
    ? false
    : isTouchTabletPortrait
      ? viewportWidth < TOUCH_TABLET_PORTRAIT_COMPRESSED_VIEWPORT_WIDTH_PX
      : isNarrowHoverDesktopWindow
        ? viewportWidth < 640 || viewportHeight < 620
        : effectiveShellWidthMode === "full"
          ? desktopClassWidth < 1400 || desktopClassHeight < 740
          : normalizedViewportWidth < 1420 || normalizedViewportHeight < 920 || isHalfWidthShell;
  const isCompressedDesktop = isTouchTabletLandscape
    ? false
    : isTouchTabletPortrait
      ? viewportWidth < TOUCH_TABLET_PORTRAIT_COMPRESSED_VIEWPORT_WIDTH_PX
      : isNarrowHoverDesktopWindow
        ? viewportWidth < 580 || viewportHeight < 560 || lowEndDevice
        : effectiveShellWidthMode === "full"
          ? desktopClassWidth < 1180 || desktopClassHeight < 660 || lowEndDevice
          : normalizedViewportWidth < 1360 || isVeryShortDesktop || lowEndDevice || isQuarterWidthShell;
  const shouldUseCompactSidebarState = isTouchTabletViewport
    ? false
    : isNarrowHoverDesktopWindow
      ? viewportWidth < 640 || lowEndDevice
      : effectiveShellWidthMode === "full"
        ? false
        : normalizedViewportWidth < 1240 || lowEndDevice || isHalfWidthShell;
  const forceCollapsedSidebar = isTouchTabletViewport
    ? false
    : isNarrowHoverDesktopWindow
      ? viewportWidth < 560 || lowEndDevice
      : effectiveShellWidthMode === "full"
        ? false
        : normalizedViewportWidth < 1180 || lowEndDevice || isQuarterWidthShell;
  const showDesktopSidebar = showSidebar;
  const activePlayerTrack = (hasPlaybackStarted || showRightPanel) ? currentTrack : null;
  const rightPanelRequested = showRightPanel;
  const effectiveSidebarCollapsed = forceCollapsedSidebar
    ? true
    : shouldUseCompactSidebarState
      ? !compactSidebarExpanded
      : sidebarCollapsed;
  const collapsedSidebarWidth = COLLAPSED_SIDEBAR_WIDTH_PX * appUiScale;
  const collapsedSidebarSize = Math.max(4, panelSizeFromPx(collapsedSidebarWidth));
  const sidebarExpandedTargetWidth = (isCompressedDesktop
    ? COMPRESSED_SIDEBAR_WIDTH_PX
    : isTightDesktop
      ? TIGHT_SIDEBAR_WIDTH_PX
      : COMFORTABLE_SIDEBAR_WIDTH_PX) * appUiScale;
  const sidebarDefaultSize = panelSizeFromPx(sidebarExpandedTargetWidth);
  const rightPanelTargetWidth = (isCompressedDesktop
    ? 248
    : isDenseDesktop
      ? 272
      : isCompactDesktop
        ? 296
        : 340) * appUiScale;
  const sidebarDockWidth = showDesktopSidebar
    ? (effectiveSidebarCollapsed ? collapsedSidebarWidth : Math.round((sidebarDefaultSize / 100) * viewportWidth))
    : 0;
  const rightPanelMainWidthFloor = isTouchTabletViewport
    ? MIN_RIGHT_PANEL_MAIN_WIDTH_PX * appUiScale
    : MIN_RIGHT_PANEL_MAIN_WIDTH_PX;
  const canDockRightPanel =
    isTouchTabletViewport ||
    (
      !lowEndDevice &&
      viewportWidth >= sidebarDockWidth + rightPanelTargetWidth + rightPanelMainWidthFloor
    );
  const shouldShowRightPanel = rightPanelRequested && canDockRightPanel && Boolean(currentTrack);
  const rightPanelDefaultSize = shouldShowRightPanel ? panelSizeFromPx(rightPanelTargetWidth) : 0;
  const rightPanelMinSize = shouldShowRightPanel ? panelSizeFromPx(rightPanelTargetWidth) : 0;
  const rightPanelMaxSize = panelSizeFromPx(rightPanelTargetWidth + ((isCompactDesktop ? 56 : 84) * appUiScale));
  const rightPanelMinWidth = rightPanelTargetWidth;
  const showShellChrome = allowShellDepthMotion || allowShellAmbientMotion;
  const showShellTopGlow = showShellChrome && location.pathname !== "/settings" && !isCompressedDesktop;
  const showRightPanelHandle =
    canDockRightPanel && shouldShowRightPanel;
  const showSidebarHandle =
    showDesktopSidebar;
  const shouldRenderRightPanel = canDockRightPanel;
  const smoothScrollEnabled =
    !isEmbedMode &&
    motionEnabled &&
    !lowEndDevice &&
    !isTouchTabletViewport;
  const effectiveSidebarDefaultSize = effectiveSidebarCollapsed
    ? collapsedSidebarSize
    : Math.max(collapsedSidebarSize, sidebarExpandedSizeRef.current || sidebarDefaultSize);
  const effectiveRightPanelDefaultSize = shouldShowRightPanel
    ? Math.min(
      Math.max(rightPanelExpandedSizeRef.current || rightPanelDefaultSize, rightPanelMinSize),
      rightPanelMaxSize,
    )
    : 0;
  const effectiveCenterDefaultSize = 100 - (showDesktopSidebar ? effectiveSidebarDefaultSize : 0) - effectiveRightPanelDefaultSize;
  const handleFullScreenExitComplete = useCallback(() => {
    if (!isFullScreen) {
      setShouldRenderFullScreenPlayer(false);
    }
  }, [isFullScreen]);

  useSmoothScroll({
    enabled: smoothScrollEnabled,
    wrapperRef: scrollRef,
    contentRef: scrollContentRef,
    lerp: 0.18,
    startDelay: 240,
    wheelMultiplier: 0.84,
  });

  const setSidebarCollapsedPreference = useCallback((next: boolean) => {
    setSidebarCollapsed(next);
    writeStoredValue(SIDEBAR_COLLAPSED_KEY, String(next));
  }, []);

  const setSidebarCollapsedMode = useCallback(
    (next: boolean) => {
      setSidebarCollapsedPreference(next);
      if (shouldUseCompactSidebarState) {
        setCompactSidebarExpanded(!next);
        return;
      }
    },
    [setSidebarCollapsedPreference, shouldUseCompactSidebarState],
  );

  const syncSidebarPanel = useCallback((collapsed: boolean) => {
    const action = collapsed ? "sync-collapse" : "sync-expand";
    const targetSize = collapsed ? collapsedSidebarSize : sidebarDefaultSize;

    sidebarSyncActionRef.current = action;

    if (!collapsed && sidebarPanelRef.current?.isCollapsed()) {
      sidebarPanelRef.current?.expand(targetSize);
    }

    sidebarPanelRef.current?.resize(targetSize);

    if (sidebarSyncActionRef.current === action) {
      sidebarSyncActionRef.current = "idle";
    }
  }, [collapsedSidebarSize, sidebarDefaultSize]);

  const expandPanel = useCallback(() => {
    setSidebarCollapsedMode(false);
    syncSidebarPanel(false);
  }, [setSidebarCollapsedMode, syncSidebarPanel]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let frameId = 0;
    const handleResize = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        const nextViewportMetrics = readShellViewportMetrics();
        startTransition(() => {
          setViewportMetrics((previousViewportMetrics) => (
            previousViewportMetrics.viewportWidth === nextViewportMetrics.viewportWidth &&
            previousViewportMetrics.viewportHeight === nextViewportMetrics.viewportHeight &&
            previousViewportMetrics.screenWidth === nextViewportMetrics.screenWidth &&
            previousViewportMetrics.screenHeight === nextViewportMetrics.screenHeight
              ? previousViewportMetrics
              : nextViewportMetrics
          ));
        });
      });
    };

    window.addEventListener("resize", handleResize);
    handleResize();
    return () => {
      window.removeEventListener("resize", handleResize);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  useEffect(() => {
    if (!activePlayerTrack) {
      setDesktopPlayerDockHeight(null);
      return;
    }

    const dock = bottomPlayerDockRef.current;
    if (!dock) return;

    const updateDockHeight = () => {
      const nextHeight = Math.round(dock.getBoundingClientRect().height);
      if (nextHeight <= 0) return;

      setDesktopPlayerDockHeight((previousHeight) => {
        if (previousHeight !== null && Math.abs(previousHeight - nextHeight) < 1) {
          return previousHeight;
        }

        return nextHeight;
      });
    };

    updateDockHeight();

    if (typeof ResizeObserver === "undefined") return;

    const resizeObserver = new ResizeObserver(() => {
      updateDockHeight();
    });

    resizeObserver.observe(dock);
    return () => resizeObserver.disconnect();
  }, [activePlayerTrack, effectiveShellWidthMode, appUiScale, isCompressedDesktop, isDenseDesktop, isCompactDesktop]);

  useEffect(() => {
    const shouldCollapse = libraryOpenState === "collapsed";
    setSidebarCollapsedPreference(shouldCollapse);

    if (shouldUseCompactSidebarState) {
      setCompactSidebarExpanded(!shouldCollapse);
      return;
    }

  }, [libraryOpenState, setSidebarCollapsedPreference, shouldUseCompactSidebarState]);

  useEffect(() => {
    if (hasRestoredRouteRef.current) return;
    hasRestoredRouteRef.current = true;

    if (!user || location.pathname !== APP_HOME_PATH || location.search || location.hash) {
      return;
    }

    const storedRoute = readStoredRoute();
    if (!storedRoute || storedRoute === APP_HOME_PATH || storedRoute.startsWith("/auth")) {
      return;
    }

    navigate(storedRoute, { replace: true });
  }, [location.hash, location.pathname, location.search, navigate, user]);

  useEffect(() => {
    if (location.pathname.startsWith("/auth")) return;
    const currentRoute = `${location.pathname}${location.search}${location.hash}`;
    writeStoredValue(LAST_ROUTE_KEY, currentRoute);
  }, [location.hash, location.pathname, location.search]);

  const navigationType = useNavigationType();
  const prevLocationKeyRef = useRef(location.key);

  // Save scroll position on navigate, and restore or reset on route changes
  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;

    // Save scroll position of the previous page before updating
    const prevKey = prevLocationKeyRef.current;
    if (prevKey) {
      scrollPositions.set(prevKey, viewport.scrollTop);
    }
    prevLocationKeyRef.current = location.key;

    // POP transition = back/forward history navigation. Restore saved scroll position.
    if (navigationType === "POP") {
      const savedPosition = scrollPositions.get(location.key) || 0;
      const lenis = (viewport as HTMLElement & { __lenis?: { scrollTo: (target: number, options?: { immediate?: boolean; force?: boolean }) => void } }).__lenis;
      if (lenis && typeof lenis.scrollTo === "function") {
        lenis.scrollTo(savedPosition, { immediate: true, force: true });
      } else {
        viewport.scrollTop = savedPosition;
      }
    } else {
      // Forward/new navigation = scroll to top
      const lenis = (viewport as HTMLElement & { __lenis?: { scrollTo: (target: number, options?: { immediate?: boolean; force?: boolean }) => void } }).__lenis;
      if (lenis && typeof lenis.scrollTo === "function") {
        lenis.scrollTo(0, { immediate: true, force: true });
      } else {
        viewport.scrollTop = 0;
      }
    }
  }, [location.pathname, location.search, location.key, navigationType]);

  const content = children ?? <Outlet />;

  useEffect(() => {
    if (isEmbedMode || !activePlayerTrack) {
      setShouldRenderFullScreenPlayer(false);
      return;
    }

    if (isFullScreen) {
      setShouldRenderFullScreenPlayer(true);
    }
  }, [activePlayerTrack, isEmbedMode, isFullScreen]);

  useEffect(() => {
    writeStoredValue(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!shouldUseCompactSidebarState) {
      setCompactSidebarExpanded(false);
    }
  }, [shouldUseCompactSidebarState]);

  useEffect(() => {
    if (!effectiveSidebarCollapsed) {
      sidebarExpandedSizeRef.current = Math.max(collapsedSidebarSize, sidebarExpandedSizeRef.current || sidebarDefaultSize);
    }
  }, [collapsedSidebarSize, effectiveSidebarCollapsed, sidebarDefaultSize]);

  useEffect(() => {
    if (!showDesktopSidebar) {
      sidebarSyncActionRef.current = "idle";
      return;
    }

    syncSidebarPanel(effectiveSidebarCollapsed);
  }, [effectiveSidebarCollapsed, showDesktopSidebar, syncSidebarPanel]);

  useEffect(() => {
    if (shouldShowRightPanel) {
      rightPanelSyncActionRef.current = "sync-expand";
      setRightPanelCollapsed(false);
      rightPanelRef.current?.expand();
    } else {
      rightPanelSyncActionRef.current = "sync-collapse";
      setRightPanelCollapsed(true);
      rightPanelRef.current?.collapse();
    }
  }, [shouldShowRightPanel]);


  useEffect(() => {
    if (!shouldShowRightPanel || rightPanelCollapsed || isRightPanelDragging) return;
    rightPanelRef.current?.resize(effectiveRightPanelDefaultSize);
  }, [effectiveRightPanelDefaultSize, isRightPanelDragging, rightPanelCollapsed, shouldShowRightPanel]);

  useEffect(() => {
    if (!activePlayerTrack || !isTouchTabletViewport) {
      touchTabletRightPanelAutoOpenedRef.current = false;
      return;
    }

    if (showRightPanel) {
      touchTabletRightPanelAutoOpenedRef.current = true;
      return;
    }

    if (!canDockRightPanel || touchTabletRightPanelAutoOpenedRef.current) {
      return;
    }

    // Dock the panel by default on iPads/tablets so queue and lyrics stay visible.
    touchTabletRightPanelAutoOpenedRef.current = true;
    setRightPanelOpen(true);
  }, [activePlayerTrack, canDockRightPanel, isTouchTabletViewport, setRightPanelOpen, showRightPanel]);

  const handleRightPanelCollapse = useCallback(() => {
    const action = rightPanelSyncActionRef.current;
    rightPanelSyncActionRef.current = "idle";

    if (action !== "sync-collapse" && shouldShowRightPanel) {
      const restoreSize = Math.min(
        Math.max(rightPanelExpandedSizeRef.current || rightPanelDefaultSize, rightPanelMinSize),
        rightPanelMaxSize,
      );

      rightPanelSyncActionRef.current = "sync-expand";
      setRightPanelCollapsed(false);

      const restorePanel = () => {
        rightPanelRef.current?.expand();
        rightPanelRef.current?.resize(restoreSize);
      };

      if (typeof queueMicrotask === "function") {
        queueMicrotask(restorePanel);
      } else {
        window.setTimeout(restorePanel, 0);
      }
      return;
    }

    setRightPanelCollapsed(true);

    if (action !== "sync-collapse") {
      setRightPanelOpen(false);
    }
  }, [rightPanelDefaultSize, rightPanelMaxSize, rightPanelMinSize, setRightPanelOpen, shouldShowRightPanel]);

  const handleRightPanelExpand = useCallback(() => {
    const action = rightPanelSyncActionRef.current;
    rightPanelSyncActionRef.current = "idle";
    setRightPanelCollapsed(false);

    if (action !== "sync-expand" && activePlayerTrack) {
      setRightPanelOpen(true);
    }
  }, [activePlayerTrack, setRightPanelOpen]);

  const handleRightPanelResize = useCallback((size: number) => {
    if (size > 0) {
      rightPanelExpandedSizeRef.current = size;
    }
  }, []);

  const handleSidebarCollapse = useCallback(() => {
    const action = sidebarSyncActionRef.current;
    sidebarSyncActionRef.current = "idle";

    if (action !== "sync-collapse") {
      setSidebarCollapsedMode(true);
    }
  }, [setSidebarCollapsedMode]);

  const handleSidebarExpand = useCallback(() => {
    const action = sidebarSyncActionRef.current;
    sidebarSyncActionRef.current = "idle";

    if (action !== "sync-expand") {
      setSidebarCollapsedMode(false);
    }
  }, [setSidebarCollapsedMode]);

  const handleSidebarResize = useCallback((size: number) => {
    if (sidebarSyncActionRef.current !== "idle") return;

    const collapseThreshold = collapsedSidebarSize + 0.5;
    if (size <= collapseThreshold && !effectiveSidebarCollapsed) {
      setSidebarCollapsedMode(true);
      return;
    }

    if (size > collapseThreshold && effectiveSidebarCollapsed) {
      setSidebarCollapsedMode(false);
    }

    if (size > collapseThreshold) {
      sidebarExpandedSizeRef.current = size;
    }
  }, [collapsedSidebarSize, effectiveSidebarCollapsed, setSidebarCollapsedMode]);

  const handleSidebarDragging = useCallback((isDragging: boolean) => {
    shellDragActiveRef.current = isDragging || isRightPanelDragging;
    setIsSidebarDragging(isDragging);
  }, [isRightPanelDragging]);

  const handleRightHandleDragging = useCallback((isDragging: boolean) => {
    shellDragActiveRef.current = isDragging || isSidebarDragging;
    setIsRightPanelDragging(isDragging);
  }, [isSidebarDragging]);

  useEffect(() => {
    shellDragActiveRef.current = isSidebarDragging || isRightPanelDragging;
  }, [isSidebarDragging, isRightPanelDragging]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      isEmbedMode ||
      !isTouchCapableDevice ||
      (!isTouchTabletViewport && hasHoverCapablePointer)
    ) {
      return;
    }

    const clearTouchShellGesture = () => {
      touchShellGestureRef.current = null;
    };

    const getGestureTarget = (clientX: number) => {
      const leftSwipeZone = Math.min(TOUCH_EDGE_GESTURE_START_ZONE_PX, Math.max(92, viewportWidth * 0.14));
      const rightSwipeZone = viewportWidth - leftSwipeZone;

      if (showDesktopSidebar && shouldUseCompactSidebarState) {
        if (effectiveSidebarCollapsed && clientX <= TOUCH_EDGE_GESTURE_TRIGGER_PX) {
          return "sidebar-open" as const;
        }

        if (!effectiveSidebarCollapsed && clientX <= leftSwipeZone) {
          return "sidebar-close" as const;
        }
      }

      if (activePlayerTrack && canDockRightPanel) {
        if (!shouldShowRightPanel && clientX >= viewportWidth - TOUCH_EDGE_GESTURE_TRIGGER_PX) {
          return "right-panel-open" as const;
        }

        if (shouldShowRightPanel && clientX >= rightSwipeZone) {
          return "right-panel-close" as const;
        }
      }

      return null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;

      const target = getGestureTarget(event.clientX);
      if (!target) return;

      touchShellGestureRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        locked: false,
        target,
      };
    };

    const handlePointerMove = (event: PointerEvent) => {
      const session = touchShellGestureRef.current;
      if (!session || session.pointerId !== event.pointerId) return;

      session.lastX = event.clientX;
      session.lastY = event.clientY;

      const deltaX = event.clientX - session.startX;
      const deltaY = event.clientY - session.startY;
      const absDeltaX = Math.abs(deltaX);
      const absDeltaY = Math.abs(deltaY);

      if (!session.locked) {
        if (absDeltaY >= TOUCH_EDGE_GESTURE_LOCK_PX && absDeltaY > absDeltaX) {
          clearTouchShellGesture();
          return;
        }

        if (absDeltaX < TOUCH_EDGE_GESTURE_LOCK_PX || absDeltaX <= absDeltaY) {
          return;
        }

        const directionMatches =
          session.target === "sidebar-open" || session.target === "right-panel-close"
            ? deltaX > 0
            : deltaX < 0;

        if (!directionMatches) {
          if (absDeltaX >= TOUCH_EDGE_GESTURE_LOCK_PX) {
            clearTouchShellGesture();
          }
          return;
        }

        session.locked = true;
      }

      event.preventDefault();
    };

    const handlePointerUp = (event: PointerEvent) => {
      const session = touchShellGestureRef.current;
      if (!session || session.pointerId !== event.pointerId) return;

      const deltaX = session.lastX - session.startX;
      const deltaY = session.lastY - session.startY;
      clearTouchShellGesture();

      if (Math.abs(deltaY) > Math.abs(deltaX) || Math.abs(deltaX) < TOUCH_EDGE_GESTURE_COMMIT_PX) {
        return;
      }

      switch (session.target) {
        case "sidebar-open":
          if (deltaX > 0) {
            expandPanel();
          }
          break;
        case "sidebar-close":
          if (deltaX < 0) {
            setSidebarCollapsedMode(true);
            syncSidebarPanel(true);
          }
          break;
        case "right-panel-open":
          if (deltaX < 0) {
            openRightPanel(rightPanelTab);
          }
          break;
        case "right-panel-close":
          if (deltaX > 0) {
            setRightPanelOpen(false);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointermove", handlePointerMove, { capture: true, passive: false });
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", clearTouchShellGesture, true);
    window.addEventListener("blur", clearTouchShellGesture);
    document.addEventListener("visibilitychange", clearTouchShellGesture);

    return () => {
      clearTouchShellGesture();
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", clearTouchShellGesture, true);
      window.removeEventListener("blur", clearTouchShellGesture);
      document.removeEventListener("visibilitychange", clearTouchShellGesture);
    };
  }, [
    activePlayerTrack,
    canDockRightPanel,
    effectiveSidebarCollapsed,
    expandPanel,
    hasHoverCapablePointer,
    isEmbedMode,
    isTouchCapableDevice,
    isTouchTabletViewport,
    openRightPanel,
    rightPanelTab,
    setRightPanelOpen,
    setSidebarCollapsedMode,
    shouldShowRightPanel,
    shouldUseCompactSidebarState,
    showDesktopSidebar,
    syncSidebarPanel,
    viewportWidth,
  ]);

  useEffect(() => {
    const recoverStuckPanelDrag = () => {
      if (!shellDragActiveRef.current) return;

      shellDragActiveRef.current = false;
      setIsSidebarDragging(false);
      setIsRightPanelDragging(false);
      setPanelGroupVersion((previous) => previous + 1);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.buttons === 0) {
        recoverStuckPanelDrag();
      }
    };

    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", recoverStuckPanelDrag, true);
    window.addEventListener("pointercancel", recoverStuckPanelDrag, true);
    window.addEventListener("blur", recoverStuckPanelDrag);
    document.addEventListener("visibilitychange", recoverStuckPanelDrag);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", recoverStuckPanelDrag, true);
      window.removeEventListener("pointercancel", recoverStuckPanelDrag, true);
      window.removeEventListener("blur", recoverStuckPanelDrag);
      document.removeEventListener("visibilitychange", recoverStuckPanelDrag);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const viewport = scrollRef.current;
    if (!viewport) return;

    const root = document.documentElement;
    let clearScrollingTimeout = 0;

    const markMainScrolling = () => {
      if (root.getAttribute("data-main-scrolling") !== "true") {
        root.setAttribute("data-main-scrolling", "true");
      }
      if (clearScrollingTimeout) {
        window.clearTimeout(clearScrollingTimeout);
      }
      clearScrollingTimeout = window.setTimeout(() => {
        root.removeAttribute("data-main-scrolling");
        clearScrollingTimeout = 0;
      }, 140);
    };

    viewport.addEventListener("wheel", markMainScrolling, { passive: true });

    return () => {
      if (clearScrollingTimeout) {
        window.clearTimeout(clearScrollingTimeout);
      }
      root.removeAttribute("data-main-scrolling");
      viewport.removeEventListener("wheel", markMainScrolling);
    };
  }, []);

  useEffect(() => {
    if (isEmbedMode || !activePlayerTrack || lowEndDevice) return;

    return scheduleBackgroundTask(() => {
      void preloadFullScreenPlayerModule().catch(() => undefined);
    }, 240);
  }, [activePlayerTrack, isEmbedMode, lowEndDevice]);

  const shellScaleStyle = {
    "--app-ui-scale": appUiScale.toFixed(4),
    "--app-reference-width": `${APP_REFERENCE_WIDTH_PX}px`,
    "--app-reference-height": `${APP_REFERENCE_HEIGHT_PX}px`,
    ...(desktopPlayerDockHeight && desktopPlayerDockHeight > 0
      ? { "--desktop-player-dock-height": `${desktopPlayerDockHeight}px` }
      : {}),
  } as CSSProperties;
  const shellDensity = isTouchTabletLandscape
    ? "comfortable"
    : isCompressedDesktop
      ? "compressed"
      : isDenseDesktop
        ? "dense"
        : isCompactDesktop
          ? "compact"
          : "comfortable";
  const interactionMode = hasHoverCapablePointer
    ? "hover"
    : isTouchCapableDevice
      ? "touch"
      : "neutral";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-interaction-mode", interactionMode);
    }
  }, [interactionMode]);

  return (
    <SidebarContext.Provider
      value={{ collapsed: effectiveSidebarCollapsed, setCollapsed: setSidebarCollapsedMode, expandPanel }}
    >
      <TrackSelectionShortcutsProvider>
        <LayoutShortcutBindings />
        <div
          className="relative flex h-screen min-h-screen w-full max-w-full flex-col overflow-hidden supports-[height:100dvh]:h-[100dvh] supports-[height:100dvh]:min-h-[100dvh]"
          data-shell-density={shellDensity}
          data-shell-height={isVeryShortDesktop ? "short" : isShortDesktop ? "medium" : "tall"}
          data-interaction-mode={interactionMode}
          data-touch-capable={isTouchCapableDevice ? "true" : undefined}
          data-touch-tablet={isTouchTabletViewport ? "true" : undefined}
          data-touch-tablet-landscape={isTouchTabletLandscape ? "true" : undefined}
          data-shell-width={effectiveShellWidthMode}
          style={shellScaleStyle}
        >
          {isEmbedMode ? (
            <main className="min-h-screen bg-[#050505]">{content}</main>
          ) : (
            <>
              {deferredUtilityChromeReady ? (
                <Suspense fallback={null}>
                  <DeferredAppDiagnosticsInbox />
                </Suspense>
              ) : null}
              <div className="fixed inset-0 z-0 bg-black" />

              <div className="relative z-10 flex-1 min-h-0">
                <LayoutDesktopShell
                  panelGroupVersion={panelGroupVersion}
                  showDesktopSidebar={showDesktopSidebar}
                  showSidebarHandle={showSidebarHandle}
                  sidebarPanelRef={sidebarPanelRef}
                  rightPanelRef={rightPanelRef}
                  effectiveSidebarDefaultSize={effectiveSidebarDefaultSize}
                  collapsedSidebarSize={collapsedSidebarSize}
                  isCompactDesktop={isCompactDesktop}
                  handleSidebarCollapse={handleSidebarCollapse}
                  handleSidebarExpand={handleSidebarExpand}
                  handleSidebarResize={handleSidebarResize}
                  handleSidebarDragging={handleSidebarDragging}
                  effectiveCenterDefaultSize={effectiveCenterDefaultSize}
                  showShellTopGlow={showShellTopGlow}
                  scrollRef={scrollRef}
                  scrollContentRef={scrollContentRef}
                  content={content}
                  hasBottomPlayer={Boolean(activePlayerTrack)}
                  showRightPanelHandle={showRightPanelHandle}
                  handleRightHandleDragging={handleRightHandleDragging}
                  effectiveRightPanelDefaultSize={effectiveRightPanelDefaultSize}
                  rightPanelMinSize={rightPanelMinSize}
                  rightPanelMaxSize={rightPanelMaxSize}
                  isRightPanelDragging={isRightPanelDragging}
                  handleRightPanelCollapse={handleRightPanelCollapse}
                  handleRightPanelExpand={handleRightPanelExpand}
                  handleRightPanelResize={handleRightPanelResize}
                  shouldShowRightPanel={shouldShowRightPanel}
                  shouldRenderRightPanel={shouldRenderRightPanel}
                  rightPanelMinWidth={rightPanelMinWidth}
                />
              </div>

              {activePlayerTrack ? (
                <div
                  ref={bottomPlayerDockRef}
                  className="fixed inset-x-0 bottom-0 z-30"
                  data-testid="bottom-player-dock"
                >
                  <Suspense fallback={null}>
                    <DeferredBottomPlayer
                      shellWidthMode={effectiveShellWidthMode}
                      touchLayout={isTouchTabletLandscape ? "tablet-landscape" : "default"}
                      touchTabletViewport={isTouchTabletViewport}
                    />
                  </Suspense>
                </div>
              ) : null}

              {!isEmbedMode && shouldRenderFullScreenPlayer ? (
                <Suspense fallback={<FullScreenPlayerFallback />}>
                  <DeferredFullScreenPlayer onExitComplete={handleFullScreenExitComplete} />
                </Suspense>
              ) : null}
            </>
          )}
        </div>
      </TrackSelectionShortcutsProvider>
    </SidebarContext.Provider>
  );
}
