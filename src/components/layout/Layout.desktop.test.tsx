import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Layout } from "@/components/layout/Layout";
import { useSidebarCollapsed } from "@/contexts/SidebarContext";

const layoutScrollMocks = vi.hoisted(() => ({
  useSmoothScroll: vi.fn(),
}));

const motionPreferenceMocks = vi.hoisted(() => ({
  hasHoverCapablePointer: true,
  lowEndDevice: false,
}));

const inputCapabilityMocks = vi.hoisted(() => ({
  touchCapable: false,
}));

const desktopLayoutMocks = vi.hoisted(() => {
  type DesktopLayoutState = {
    currentTrack: {
      id: string;
      title: string;
      artist: string;
      album: string;
      duration: number;
      year: number;
      coverUrl: string;
      canvasColor: string;
    };
    hasPlaybackStarted: boolean;
    isFullScreen: boolean;
    showRightPanel: boolean;
    rightPanelTab: "lyrics" | "queue";
  };

  const baseState = {
    currentTrack: {
      id: "track-1",
      title: "Midnight City",
      artist: "M83",
      album: "Hurry Up, We're Dreaming",
      duration: 250,
      year: 2011,
      coverUrl: "/cover-midnight-city.jpg",
      canvasColor: "210 80% 56%",
    },
    hasPlaybackStarted: true,
    isFullScreen: false,
    showRightPanel: true,
    rightPanelTab: "lyrics" as const,
  };

  let state: DesktopLayoutState = { ...baseState };
  const listeners = new Set<() => void>();

  const emit = () => {
    listeners.forEach((listener) => listener());
  };

  const getSnapshot = () => state;

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot,
    setRightPanelOpen: vi.fn((open: boolean) => {
      if (state.showRightPanel === open) return;
      state = {
        ...state,
        hasPlaybackStarted: Boolean(state.currentTrack) || state.hasPlaybackStarted,
        showRightPanel: open,
      };
      emit();
    }),
    openRightPanel: vi.fn((tab: "lyrics" | "queue") => {
      state = {
        ...state,
        hasPlaybackStarted: Boolean(state.currentTrack) || state.hasPlaybackStarted,
        showRightPanel: true,
        rightPanelTab: tab,
      };
      emit();
    }),
    setRightPanelTab: vi.fn((tab: "lyrics" | "queue") => {
      if (state.rightPanelTab === tab) return;
      state = { ...state, rightPanelTab: tab };
      emit();
    }),
    setFullScreen: vi.fn((isFullScreen: boolean) => {
      if (state.isFullScreen === isFullScreen) return;
      state = { ...state, isFullScreen };
      emit();
    }),
    reset() {
      state = { ...baseState };
      listeners.clear();
      this.setRightPanelOpen.mockClear();
      this.openRightPanel.mockClear();
      this.setRightPanelTab.mockClear();
      this.setFullScreen.mockClear();
    },
  };
});

vi.mock("@/contexts/PlayerContext", async () => {
  const React = await import("react");

  return {
    usePlayer: () => {
      const snapshot = React.useSyncExternalStore(
        desktopLayoutMocks.subscribe,
        desktopLayoutMocks.getSnapshot,
        desktopLayoutMocks.getSnapshot,
      );

      return {
        ...snapshot,
        currentTime: 0,
        isPlaying: true,
        queue: [snapshot.currentTrack],
        addToQueue: vi.fn(),
        next: vi.fn(),
        openRightPanel: desktopLayoutMocks.openRightPanel,
        play: vi.fn(),
        playAlbum: vi.fn(),
        previous: vi.fn(),
        removeFromQueue: vi.fn(),
        reorderQueue: vi.fn(),
        seek: vi.fn(),
        setCrossfadeDuration: vi.fn(),
        setEqBandGain: vi.fn(),
        setMonoAudioEnabled: vi.fn(),
        setPlaybackSpeed: vi.fn(),
        setPreampDb: vi.fn(),
        setPreservePitch: vi.fn(),
        setQuality: vi.fn(),
        setFullScreen: desktopLayoutMocks.setFullScreen,
        setRightPanelOpen: desktopLayoutMocks.setRightPanelOpen,
        setRightPanelTab: desktopLayoutMocks.setRightPanelTab,
        setSleepTimer: vi.fn(),
        setVolume: vi.fn(),
        startTrackMix: vi.fn(),
        toggleEqualizer: vi.fn(),
        toggleNormalization: vi.fn(),
        togglePlay: vi.fn(),
        toggleRepeat: vi.fn(),
        toggleRightPanel: vi.fn(),
        toggleShuffle: vi.fn(),
      };
    },
    usePlayerTimeline: () => ({
      currentTime: 0,
      duration: 250,
      pendingSeekTime: null,
    }),
  };
});

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    showSidebar: true,
    libraryOpenState: "expanded" as const,
    animationMode: "full" as const,
  }),
}));

vi.mock("@/hooks/ui/useEmbedMode", () => ({
  useEmbedMode: () => false,
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: true,
    allowShellAmbientMotion: false,
    allowShellDepthMotion: false,
    hasHoverCapablePointer: motionPreferenceMocks.hasHoverCapablePointer,
    lowEndDevice: motionPreferenceMocks.lowEndDevice,
    strongDesktopEffects: true,
  }),
}));

vi.mock("@/hooks/ui/useSmoothScroll", () => ({
  useSmoothScroll: layoutScrollMocks.useSmoothScroll,
}));

vi.mock("@/hooks/ui/useKeyboardShortcuts", () => ({
  useKeyboardShortcuts: () => {},
}));

vi.mock("@/hooks/library/usePlayHistoryRecorder", () => ({
  usePlayHistoryRecorder: () => {},
}));

vi.mock("@/contexts/TrackSelectionShortcutsContext", () => ({
  TrackSelectionShortcutsProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/diagnostics/AppDiagnosticsInbox", () => ({
  AppDiagnosticsInbox: () => null,
}));

vi.mock("@/components/shell/AppSidebar", () => ({
  AppSidebar: () => <div data-testid="app-sidebar">Sidebar</div>,
}));

vi.mock("@/components/library/LibraryCollection", () => ({
  LibraryCollection: () => <div data-testid="library-collection">Library Collection</div>,
}));

vi.mock("@/components/shell/RightPanel", async () => {
  const React = await import("react");

  return {
    RightPanel: () => {
      const snapshot = React.useSyncExternalStore(
        desktopLayoutMocks.subscribe,
        desktopLayoutMocks.getSnapshot,
        desktopLayoutMocks.getSnapshot,
      );

      if (!snapshot.showRightPanel) {
        return null;
      }

      return <aside data-testid="right-panel">Right Panel</aside>;
    },
  };
});

vi.mock("@/components/shell/BottomPlayer", () => ({
  BottomPlayer: () => (
    <button type="button" onClick={() => desktopLayoutMocks.openRightPanel("queue")}>
      Open queue
    </button>
  ),
}));

vi.mock("@/components/fullscreen-player/FullScreenPlayer", async () => {
  const React = await import("react");

  return {
    FullScreenPlayer: ({ onExitComplete }: { onExitComplete?: () => void }) => {
      const snapshot = React.useSyncExternalStore(
        desktopLayoutMocks.subscribe,
        desktopLayoutMocks.getSnapshot,
        desktopLayoutMocks.getSnapshot,
      );

      return (
        <div data-testid="fullscreen-player">
          <span>{snapshot.isFullScreen ? "open" : "closing"}</span>
          {!snapshot.isFullScreen ? (
            <button type="button" onClick={onExitComplete}>
              Finish fullscreen exit
            </button>
          ) : null}
        </div>
      );
    },
  };
});

vi.mock("@/components/ui/scroll-area", async () => {
  const React = await import("react");

  return {
    ScrollArea: React.forwardRef(function ScrollArea(
      {
        children,
        className,
        viewportProps,
      }: {
        children: ReactNode;
        className?: string;
        viewportProps?: Record<string, string>;
      },
      ref: React.ForwardedRef<HTMLDivElement>,
    ) {
      return (
        <div ref={ref} className={className}>
          <div {...viewportProps}>{children}</div>
        </div>
      );
    }),
  };
});

vi.mock("@/components/ui/resizable", async () => {
  const React = await import("react");

  type PanelProps = {
    children: ReactNode;
    className?: string;
    collapsible?: boolean;
    collapsedSize?: number;
    defaultSize?: number;
    id?: string;
    maxSize?: number;
    minSize?: number;
    onCollapse?: () => void;
    onExpand?: () => void;
    onResize?: (size: number, prevSize: number | undefined) => void;
    style?: React.CSSProperties;
  };

  const ResizablePanel = React.forwardRef(function ResizablePanel(
    { children, className, collapsible = false, collapsedSize = 0, defaultSize = 0, id, maxSize, minSize, onCollapse, onExpand, onResize, style }: PanelProps,
    ref: React.ForwardedRef<{
      collapse: () => void;
      expand: () => void;
      getId: () => string;
      getSize: () => number;
      isCollapsed: () => boolean;
      isExpanded: () => boolean;
      resize: (size: number) => void;
    }>,
  ) {
    const [collapsed, setCollapsed] = React.useState(collapsible && defaultSize <= collapsedSize);
    const [renderedSize, setRenderedSize] = React.useState(
      collapsible && defaultSize <= collapsedSize ? collapsedSize : defaultSize,
    );
    const sizeRef = React.useRef(collapsible && defaultSize <= collapsedSize ? collapsedSize : defaultSize);
    const expandedSizeRef = React.useRef(
      defaultSize > collapsedSize ? defaultSize : Math.max(defaultSize, collapsedSize + 6),
    );

    React.useEffect(() => {
      if (!collapsible) {
        setCollapsed(false);
      }
    }, [collapsible]);

    const setPanelSize = React.useCallback((nextSize: number) => {
      let clampedSize = nextSize <= collapsedSize
        ? collapsedSize
        : Math.min(Math.max(nextSize, minSize ?? nextSize), maxSize ?? nextSize);

      if (collapsible && (minSize ?? 0) > collapsedSize && nextSize < (minSize ?? 0)) {
        const halfwayPoint = (collapsedSize + (minSize ?? 0)) / 2;
        clampedSize = nextSize < halfwayPoint ? collapsedSize : (minSize ?? nextSize);
      }

      const previousSize = sizeRef.current;
      if (previousSize === clampedSize) return;
      sizeRef.current = clampedSize;
      setRenderedSize(clampedSize);
      if (clampedSize > collapsedSize) {
        expandedSizeRef.current = clampedSize;
      }
      onResize?.(clampedSize, previousSize);
    }, [collapsedSize, collapsible, maxSize, minSize, onResize]);

    const setPanelCollapsed = React.useCallback((nextCollapsed: boolean) => {
      if (!collapsible) {
        setCollapsed(false);
        setPanelSize(nextCollapsed ? collapsedSize : expandedSizeRef.current);
        return;
      }

      if (collapsed === nextCollapsed) return;

      setCollapsed(nextCollapsed);
      if (nextCollapsed) {
        onCollapse?.();
        setPanelSize(collapsedSize);
      } else {
        onExpand?.();
        setPanelSize(defaultSize);
      }
    }, [collapsed, collapsedSize, collapsible, defaultSize, onCollapse, onExpand, setPanelSize]);

    React.useImperativeHandle(ref, () => ({
      collapse: () => setPanelCollapsed(true),
      expand: () => setPanelCollapsed(false),
      getId: () => id ?? "panel",
      getSize: () => sizeRef.current,
      isCollapsed: () => collapsed,
      isExpanded: () => !collapsed,
      resize: (size: number) => {
        setPanelSize(size);
        if (collapsible) {
          setPanelCollapsed(size <= collapsedSize);
        } else {
          setCollapsed(false);
        }
      },
    }), [collapsed, collapsedSize, collapsible, id, setPanelCollapsed, setPanelSize]);

    return (
      <div
        className={className}
        data-collapsed={collapsed ? "true" : "false"}
        data-size={String(renderedSize)}
        data-testid={id}
        style={style}
      >
        {id === "app-shell-sidebar" ? (
          <div>
            <button type="button" data-testid={`${id}-collapse-trigger`} onClick={() => setPanelCollapsed(true)}>
              Collapse left panel
            </button>
            <button type="button" data-testid={`${id}-expand-trigger`} onClick={() => setPanelCollapsed(false)}>
              Expand left panel
            </button>
            <button type="button" data-testid={`${id}-resize-collapsed-trigger`} onClick={() => {
              setPanelSize(collapsedSize);
              if (collapsible) {
                setPanelCollapsed(true);
              }
            }}>
              Resize left panel to collapsed
            </button>
            <button type="button" data-testid={`${id}-resize-expanded-trigger`} onClick={() => {
              setPanelSize(Math.max(defaultSize, expandedSizeRef.current, collapsedSize + 6));
              if (collapsible) {
                setPanelCollapsed(false);
              }
            }}>
              Resize left panel to expanded
            </button>
          </div>
        ) : null}
        {id === "app-shell-right-panel" ? (
          <div>
            <button type="button" data-testid={`${id}-collapse-trigger`} onClick={() => setPanelCollapsed(true)}>
              Collapse right panel
            </button>
            <button type="button" data-testid={`${id}-expand-trigger`} onClick={() => setPanelCollapsed(false)}>
              Expand right panel
            </button>
            <button type="button" data-testid={`${id}-resize-custom-trigger`} onClick={() => {
              const nextSize = Math.min(maxSize ?? defaultSize + 8, Math.max(sizeRef.current + 6, (minSize ?? defaultSize) + 6));
              setPanelSize(nextSize);
              if (collapsible) {
                setPanelCollapsed(false);
              }
            }}>
              Resize right panel wider
            </button>
          </div>
        ) : null}
        {children}
      </div>
    );
  });

  return {
    ResizableHandle: ({
      className,
      onDragging,
    }: {
      className?: string;
      onDragging?: (isDragging: boolean) => void;
    }) => {
      const handleId = className?.includes("w-2") ? "right-resizable-handle" : "left-resizable-handle";
      return (
        <div className={className} data-testid={handleId}>
          <button type="button" data-testid={`${handleId}-drag-start`} onClick={() => onDragging?.(true)}>
            Start drag
          </button>
          <button type="button" data-testid={`${handleId}-drag-end`} onClick={() => onDragging?.(false)}>
            End drag
          </button>
        </div>
      );
    },
    ResizablePanel,
    ResizablePanelGroup: ({ children, className }: { children: ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  };
});

function SidebarStateProbe() {
  const { collapsed } = useSidebarCollapsed();

  return <div data-testid="sidebar-state">{collapsed ? "collapsed" : "expanded"}</div>;
}

function renderLayout() {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={["/"]}
    >
      <Layout>
        <SidebarStateProbe />
      </Layout>
    </MemoryRouter>,
  );
}

function dispatchTouchPointer(type: string, init: Pick<PointerEventInit, "clientX" | "clientY" | "pointerId">) {
  const event = new Event(type, {
    bubbles: true,
    cancelable: true,
  }) as Event & {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: string;
  };

  Object.defineProperties(event, {
    clientX: { configurable: true, value: init.clientX ?? 0 },
    clientY: { configurable: true, value: init.clientY ?? 0 },
    pointerId: { configurable: true, value: init.pointerId ?? 1 },
    pointerType: { configurable: true, value: "touch" },
  });

  window.dispatchEvent(event);
}

describe("Layout desktop shell", () => {
  beforeEach(() => {
    desktopLayoutMocks.reset();
    layoutScrollMocks.useSmoothScroll.mockClear();
    motionPreferenceMocks.hasHoverCapablePointer = true;
    motionPreferenceMocks.lowEndDevice = false;
    inputCapabilityMocks.touchCapable = false;
    const storage = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      },
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: inputCapabilityMocks.touchCapable &&
          (query.includes("(pointer: coarse)") || query.includes("(any-pointer: coarse)")),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: inputCapabilityMocks.touchCapable ? 5 : 0,
    });
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1600,
        width: 1600,
        availHeight: 1000,
        height: 1000,
      },
    });
  });

  it("keeps the left sidebar state unchanged when the right panel collapses and reopens", async () => {
    renderLayout();

    expect(screen.getByTestId("bottom-player-dock")).toHaveClass("fixed", "inset-x-0", "bottom-0");
    expect(document.querySelector("main")).toHaveClass("page-main-content");
    expect(screen.getByTestId("app-shell-main")).toBeInTheDocument();

    await screen.findByTestId("right-panel");
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");

    fireEvent.click(screen.getByText("Open queue"));

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
  });

  it("measures the desktop player dock and exposes its live height to layout spacing", async () => {
    const getBoundingClientRectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function mockRect() {
      if (this.getAttribute("data-testid") === "bottom-player-dock") {
        return {
          x: 0,
          y: 0,
          width: 1440,
          height: 134,
          top: 0,
          right: 1440,
          bottom: 134,
          left: 0,
          toJSON: () => ({}),
        };
      }

      return {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        toJSON: () => ({}),
      };
    });

    try {
      const { container } = renderLayout();

      await screen.findByTestId("bottom-player-dock");

      await waitFor(() => {
        expect(container.querySelector("[data-shell-width]")?.getAttribute("style")).toContain("--desktop-player-dock-height: 134px");
      });
    } finally {
      getBoundingClientRectSpy.mockRestore();
    }
  });

  it("keeps the right panel open when the resizer reports an incidental collapse", async () => {
    renderLayout();

    await screen.findByTestId("right-panel");

    fireEvent.click(screen.getByTestId("app-shell-right-panel-collapse-trigger"));

    await waitFor(() => {
      expect(desktopLayoutMocks.getSnapshot().showRightPanel).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(desktopLayoutMocks.setRightPanelOpen).not.toHaveBeenCalledWith(false);
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
  });

  it("keeps the resized right panel width after the drag ends", async () => {
    renderLayout();

    const rightPanel = await screen.findByTestId("app-shell-right-panel");
    const initialSize = Number(rightPanel.getAttribute("data-size"));

    fireEvent.click(screen.getByTestId("app-shell-right-panel-resize-custom-trigger"));

    await waitFor(() => {
      expect(Number(screen.getByTestId("app-shell-right-panel").getAttribute("data-size"))).toBeGreaterThan(initialSize);
    });

    const resizedSize = Number(screen.getByTestId("app-shell-right-panel").getAttribute("data-size"));

    fireEvent.click(screen.getByTestId("right-resizable-handle-drag-start"));
    fireEvent.click(screen.getByTestId("right-resizable-handle-drag-end"));

    await waitFor(() => {
      expect(Number(screen.getByTestId("app-shell-right-panel").getAttribute("data-size"))).toBe(resizedSize);
    });
  });

  it("collapses the left sidebar into the compact rail and expands it back", async () => {
    renderLayout();

    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");

    fireEvent.click(screen.getByTestId("app-shell-sidebar-collapse-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    fireEvent.click(screen.getByTestId("app-shell-sidebar-expand-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });
  });

  it("keeps the fullscreen player mounted until its close animation finishes", async () => {
    renderLayout();

    act(() => {
      desktopLayoutMocks.setFullScreen(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId("fullscreen-player")).toHaveTextContent("open");
    });

    act(() => {
      desktopLayoutMocks.setFullScreen(false);
    });

    expect(screen.getByTestId("fullscreen-player")).toHaveTextContent("closing");

    fireEvent.click(screen.getByRole("button", { name: "Finish fullscreen exit" }));

    await waitFor(() => {
      expect(screen.queryByTestId("fullscreen-player")).not.toBeInTheDocument();
    });
  });

  it("switches to the compact rail when the left panel is resized down to the collapsed width", async () => {
    renderLayout();

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-collapsed-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });
  });

  it("lets the user drag the compact left sidebar back out of compact mode", async () => {
    window.innerWidth = 1400;
    renderLayout();

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-collapsed-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    expect(screen.getByTestId("app-shell-sidebar")).toHaveAttribute("data-collapsed", "true");

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-expanded-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });

    expect(screen.getByTestId("app-shell-sidebar")).toHaveAttribute("data-collapsed", "false");
  });

  it("keeps a 720p display aligned to the 1080p desktop density", async () => {
    window.innerWidth = 1280;
    window.innerHeight = 720;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1280,
        width: 1280,
        availHeight: 720,
        height: 720,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });

    const shell = container.querySelector("[data-shell-density]");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(shell).toHaveAttribute("data-shell-height", "tall");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(1280 / 1920, 2);

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-collapsed-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-expanded-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });
  });

  it("preserves the user's sidebar choice when a desktop window drops to 720p", async () => {
    renderLayout();

    fireEvent.click(screen.getByTestId("app-shell-sidebar-collapse-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    act(() => {
      window.innerWidth = 1280;
      window.innerHeight = 720;
      Object.defineProperty(window, "screen", {
        configurable: true,
        value: {
          availWidth: 1280,
          width: 1280,
          availHeight: 720,
          height: 720,
        },
      });
      window.dispatchEvent(new Event("resize"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    fireEvent.click(screen.getByTestId("app-shell-sidebar-expand-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });
  });

  it("keeps the left sidebar expanded after leaving compact desktop mode", async () => {
    window.innerWidth = 1400;
    renderLayout();

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-collapsed-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed");
    });

    fireEvent.click(screen.getByTestId("app-shell-sidebar-resize-expanded-trigger"));

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });

    act(() => {
      window.innerWidth = 1600;
      window.dispatchEvent(new Event("resize"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });
  });

  it("keeps 720p-class browser chrome aligned to the 1080p desktop density", async () => {
    window.innerWidth = 1280;
    window.innerHeight = 640;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1280,
        width: 1280,
        availHeight: 680,
        height: 720,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-density]");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(shell).toHaveAttribute("data-shell-height", "tall");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(640 / 1080, 2);
  });

  it("keeps taller-display browser chrome on the 1080p desktop density curve", async () => {
    window.innerWidth = 1280;
    window.innerHeight = 654;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1512,
        width: 1512,
        availHeight: 874,
        height: 982,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-density]");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(shell).toHaveAttribute("data-shell-height", "tall");
  });

  it("keeps a 1366x768 laptop window on the same density as 1080p", async () => {
    window.innerWidth = 1366;
    window.innerHeight = 768;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1366,
        width: 1366,
        availHeight: 768,
        height: 768,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-shell-density]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(shell).toHaveAttribute("data-shell-height", "tall");
  });

  it("undocks the right panel in narrow windows and restores it after expanding again", async () => {
    renderLayout();

    await screen.findByTestId("right-panel");

    act(() => {
      window.innerWidth = 560;
      window.dispatchEvent(new Event("resize"));
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId("desktop-shell-workspace")).not.toBeInTheDocument();
    expect(desktopLayoutMocks.getSnapshot().showRightPanel).toBe(true);

    act(() => {
      window.innerWidth = 1600;
      window.dispatchEvent(new Event("resize"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(desktopLayoutMocks.getSnapshot().showRightPanel).toBe(true);
  });

  it("keeps the desktop shell active on narrow viewports", async () => {
    window.innerWidth = 720;
    window.innerHeight = 1280;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 720,
        width: 720,
        availHeight: 1280,
        height: 1280,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("desktop-shell-workspace")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Primary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Now playing panel" })).not.toBeInTheDocument();

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
  });

  it("prefers hover interaction mode on hybrid desktops that also report touch capability", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = true;
    inputCapabilityMocks.touchCapable = true;

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-interaction-mode]");
    expect(shell).toHaveAttribute("data-interaction-mode", "hover");
    expect(shell).toHaveAttribute("data-touch-capable", "true");
  });

  it("keeps iPad-style landscape tablets on the full desktop shell while allowing panel dragging", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 1180;
    window.innerHeight = 820;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1180,
        width: 1180,
        availHeight: 820,
        height: 820,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(shell).toHaveAttribute("data-touch-tablet-landscape", "true");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(
      Math.min(1180 / 1366, 820 / 1024),
      2,
    );
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
  });

  it("keeps the docked right sidebar on landscape touch tablets instead of opening a floating panel", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 1180;
    window.innerHeight = 820;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1180,
        width: 1180,
        availHeight: 820,
        height: 820,
      },
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).toBeInTheDocument();
    });

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Open queue"));

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("floating-right-panel")).not.toBeInTheDocument();
  });

  it("keeps regular portrait iPads on the regular desktop shell scale", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 820;
    window.innerHeight = 1180;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 820,
        width: 820,
        availHeight: 1180,
        height: 1180,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-touch-tablet", "true");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(
      0.68,
      2,
    );
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
  });

  it("keeps the docked right sidebar on portrait touch tablets when reopening from the player", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 820;
    window.innerHeight = 1180;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 820,
        width: 820,
        availHeight: 1180,
        height: 1180,
      },
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).toBeInTheDocument();
    });

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Open queue"));

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("floating-right-panel")).not.toBeInTheDocument();
  });

  it("auto-opens the docked right sidebar for touch tablets when playback resumes with the panel closed", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 820;
    window.innerHeight = 1180;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 820,
        width: 820,
        availHeight: 1180,
        height: 1180,
      },
    });

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });
    desktopLayoutMocks.setRightPanelOpen.mockClear();

    renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    expect(desktopLayoutMocks.setRightPanelOpen).toHaveBeenCalledWith(true);
  });

  it("keeps the docked right sidebar on iPad mini portrait touch tablets", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 744;
    window.innerHeight = 1133;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 744,
        width: 744,
        availHeight: 1133,
        height: 1133,
      },
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Open queue"));

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("floating-right-panel")).not.toBeInTheDocument();
  });

  it("keeps the docked right sidebar on 11-inch iPads even when browser chrome trims the portrait viewport", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 694;
    window.innerHeight = 1112;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 834,
        width: 834,
        availHeight: 1194,
        height: 1194,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-touch-tablet]");
    expect(shell).toHaveAttribute("data-touch-tablet", "true");
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Open queue"));

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("floating-right-panel")).not.toBeInTheDocument();
  });

  it("keeps the desktop shell active on 11-inch iPads when Safari trims the portrait viewport further", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 620;
    window.innerHeight = 1112;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 834,
        width: 834,
        availHeight: 1194,
        height: 1194,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-touch-tablet]");
    expect(shell).toHaveAttribute("data-touch-tablet", "true");
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
  });

  it("keeps the docked right sidebar when Safari trims portrait iPad viewports below 600px", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 580;
    window.innerHeight = 1112;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 834,
        width: 834,
        availHeight: 1194,
        height: 1194,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-touch-tablet]");
    expect(shell).toHaveAttribute("data-touch-tablet", "true");
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
  });

  it("keeps the docked right sidebar on touch tablets even when the device is flagged low-end", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    motionPreferenceMocks.lowEndDevice = true;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 820;
    window.innerHeight = 1180;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 820,
        width: 820,
        availHeight: 1180,
        height: 1180,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-touch-tablet]");
    expect(shell).toHaveAttribute("data-touch-tablet", "true");
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
  });

  it("keeps touch-tablet users on the full sidebar instead of collapsing into the compact rail", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 1180;
    window.innerHeight = 820;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1180,
        width: 1180,
        availHeight: 820,
        height: 820,
      },
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });

    act(() => {
      dispatchTouchPointer("pointerdown", { clientX: 120, clientY: 240, pointerId: 31 });
      dispatchTouchPointer("pointermove", { clientX: 20, clientY: 246, pointerId: 31 });
      dispatchTouchPointer("pointerup", { clientX: 20, clientY: 246, pointerId: 31 });
    });

    await waitFor(() => {
      expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded");
    });
  });

  it("reopens the remembered right panel tab from a right-edge swipe on touch tablets", async () => {
    motionPreferenceMocks.hasHoverCapablePointer = false;
    inputCapabilityMocks.touchCapable = true;
    window.innerWidth = 1180;
    window.innerHeight = 820;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1180,
        width: 1180,
        availHeight: 820,
        height: 820,
      },
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });

    act(() => {
      desktopLayoutMocks.setRightPanelOpen(false);
    });

    await waitFor(() => {
      expect(screen.queryByTestId("right-panel")).not.toBeInTheDocument();
    });

    act(() => {
      dispatchTouchPointer("pointerdown", { clientX: 1178, clientY: 300, pointerId: 41 });
      dispatchTouchPointer("pointermove", { clientX: 1076, clientY: 304, pointerId: 41 });
      dispatchTouchPointer("pointerup", { clientX: 1076, clientY: 304, pointerId: 41 });
    });

    await waitFor(() => {
      expect(screen.getByTestId("right-panel")).toBeInTheDocument();
    });
    expect(desktopLayoutMocks.openRightPanel).toHaveBeenCalledWith("lyrics");
  });

  it("keeps hybrid touch laptops on the full desktop shell while keeping drag handles available", async () => {
    inputCapabilityMocks.touchCapable = true;
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });
    window.innerWidth = 1280;
    window.innerHeight = 900;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 1280,
        width: 1280,
        availHeight: 900,
        height: 900,
      },
    });

    const { container } = renderLayout();

    await waitFor(() => {
      expect(screen.getByTestId("app-sidebar")).toBeInTheDocument();
    });

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).not.toHaveAttribute("data-touch-tablet");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(
      Math.min(1280 / 1920, 900 / 1080),
      2,
    );
    expect(screen.getByTestId("left-resizable-handle")).toBeInTheDocument();
    expect(screen.getByTestId("right-resizable-handle")).toBeInTheDocument();
    expect(layoutScrollMocks.useSmoothScroll).toHaveBeenCalledWith(expect.objectContaining({
      enabled: true,
      wrapperRef: expect.any(Object),
      contentRef: expect.any(Object),
    }));
  });

  it("keeps smooth scrolling enabled on narrow viewports", async () => {
    window.innerWidth = 720;
    window.innerHeight = 1280;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 720,
        width: 720,
        availHeight: 1280,
        height: 1280,
      },
    });

    renderLayout();

    expect(layoutScrollMocks.useSmoothScroll).toHaveBeenCalledWith(expect.objectContaining({
      enabled: true,
      lerp: 0.18,
      startDelay: 240,
      wheelMultiplier: 0.84,
      wrapperRef: expect.any(Object),
      contentRef: expect.any(Object),
    }));
  });

  it("enables smooth scrolling for the desktop shell", async () => {
    window.innerWidth = 1600;
    window.innerHeight = 980;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 2560,
        width: 2560,
        availHeight: 1440,
        height: 1440,
      },
    });

    renderLayout();

    expect(layoutScrollMocks.useSmoothScroll).toHaveBeenCalledWith(expect.objectContaining({
      enabled: true,
      lerp: 0.18,
      startDelay: 240,
      wheelMultiplier: 0.84,
      wrapperRef: expect.any(Object),
      contentRef: expect.any(Object),
    }));
  });

  it("keeps a 1080p-class viewport in the full desktop shell on a larger display", async () => {
    window.innerWidth = 1920;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 3840,
        width: 3840,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
  });

  it("keeps a 1440p display on the 1080p desktop reference scale", async () => {
    window.innerWidth = 2560;
    window.innerHeight = 1440;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 2560,
        width: 2560,
        availHeight: 1440,
        height: 1440,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(2560 / 1920, 2);
  });

  it("keeps a 4k display on the 1080p desktop reference scale", async () => {
    window.innerWidth = 3840;
    window.innerHeight = 2160;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 3840,
        width: 3840,
        availHeight: 2160,
        height: 2160,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "full");
    expect(shell).toHaveAttribute("data-shell-density", "comfortable");
    expect(Number(shell?.getAttribute("style")?.match(/--app-ui-scale:\s*([0-9.]+)/)?.[1] ?? 0)).toBeCloseTo(2, 2);
  });

  it("still treats a truly narrower snapped window on a large display as a half-width shell", async () => {
    window.innerWidth = 1440;
    Object.defineProperty(window, "screen", {
      configurable: true,
      value: {
        availWidth: 3840,
        width: 3840,
      },
    });

    const { container } = renderLayout();

    await screen.findByTestId("right-panel");

    const shell = container.querySelector("[data-shell-width]");
    expect(shell).toHaveAttribute("data-shell-width", "half");
    expect(shell).toHaveAttribute("data-shell-density", "dense");
  });
});
