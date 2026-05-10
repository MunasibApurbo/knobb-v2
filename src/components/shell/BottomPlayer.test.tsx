import type { ButtonHTMLAttributes, ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import { BottomPlayer } from "@/components/shell/BottomPlayer";
import {
  bottomPlayerPauseIconClassName,
  bottomPlayerSkipIconClassName,
  bottomPlayerTransportIconClassName,
} from "@/components/player/transportControlStyles";

const inputCapabilityMocks = vi.hoisted(() => ({
  touchCapable: false,
}));
const openRightPanel = vi.fn();
const setVolume = vi.fn();
const seek = vi.fn();
const toggleLike = vi.fn();
const togglePlay = vi.fn();
const next = vi.fn();
const previous = vi.fn();
const toggleShuffle = vi.fn();
const toggleRepeat = vi.fn();
const toggleFullScreen = vi.fn();
const { triggerRightPanelHaptic } = vi.hoisted(() => ({
  triggerRightPanelHaptic: vi.fn(),
}));
let mockTitleLineMode: "single" | "double" = "single";
let mockQualityBadgeVisibility: "show" | "hide" = "show";
let mockSeekbarStyle: "visualizer" | "capsule" | "material" = "visualizer";
let mockBottomPlayerStyle: "current" | "black" = "current";
let mockRightPanelStyle: "classic" | "artwork" = "classic";
let mockAllowHeavyBlur = false;
let mockPreferLightweightMotion = false;
let mockTimelineCurrentTime = 24;
let mockTimelineDuration = 180;
let mockTimelinePendingSeekTime: number | null = null;
let mockShowRightPanel = false;
let mockRightPanelTab: "queue" | "lyrics" = "queue";
let mockIsLoading = false;

vi.mock("framer-motion", async () => {
  const React = await import("react");

  const createMockMotionComponent = (tag: keyof JSX.IntrinsicElements) =>
    React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(function MockMotionComponent(
      { children, ...props },
      ref,
    ) {
      const {
        animate,
        exit,
        initial,
        layout,
        layoutId,
        transition,
        variants,
        whileHover,
        whileTap,
        ...domProps
      } = props as Record<string, unknown>;
      const layoutProps = layout === undefined ? {} : { "data-motion-layout": String(layout) };
      void animate;
      void exit;
      void initial;
      void layoutId;
      void transition;
      void variants;
      void whileHover;
      void whileTap;
      return React.createElement(tag, { ...domProps, ...layoutProps, ref }, children);
    });

  const motion = Object.assign(
    (Component: React.ComponentType<Record<string, unknown>>) =>
      React.forwardRef<HTMLElement, Record<string, unknown>>(function MockMotionWrapper(props, ref) {
        return <Component {...props} ref={ref} />;
      }),
    {
      div: createMockMotionComponent("div"),
      img: createMockMotionComponent("img"),
      p: createMockMotionComponent("p"),
      button: createMockMotionComponent("button"),
      span: createMockMotionComponent("span"),
    },
  );

  return {
    AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
    motion,
  };
});

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & Record<string, unknown>) => {
    const { allowGlobalShortcuts, whileHover, whileTap, transition, ...buttonProps } = props;
    void allowGlobalShortcuts;
    void whileHover;
    void whileTap;
    void transition;
    return (
      <button type="button" {...buttonProps}>
        {children}
      </button>
    );
  },
}));

vi.mock("@/components/artist/ArtistsLink", () => ({
  ArtistsLink: ({ name }: { name: string }) => <span>{name}</span>,
}));

vi.mock("@/components/context-menu/TrackContextMenu", () => ({
  TrackContextMenu: ({
    children,
    contentClassName,
  }: {
    children: ReactNode;
    contentClassName?: string;
  }) => (
    <div data-testid="bottom-player-track-context-menu" data-content-class={contentClassName}>
      {children}
    </div>
  ),
}));

vi.mock("@/components/settings/PlayerSettings", () => ({
  PlayerSettings: () => <button type="button" data-testid="player-settings">Player settings</button>,
}));

vi.mock("@/components/visualizers/VisualizerSelector", () => ({
  VisualizerSelector: ({ className }: { className?: string }) => <div className={className}>Visualizer</div>,
}));

vi.mock("@/lib/ui/haptics", () => ({
  triggerRightPanelHaptic,
}));

vi.mock("@/components/player/VolumeBar", () => ({
  VolumeBar: ({ volume, onChange }: { volume: number; onChange: (value: number) => void }) => (
    <input
      aria-label="Volume"
      type="range"
      value={volume}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  ),
}));

vi.mock("@/contexts/LikedSongsContext", () => ({
  useLikedSongs: () => ({
    isLiked: () => false,
    toggleLike,
  }),
}));

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    bottomPlayerStyle: mockBottomPlayerStyle,
    playerButtonsLayout: "centered",
    rightPanelStyle: mockRightPanelStyle,
    titleLineMode: mockTitleLineMode,
    explicitBadgeVisibility: "show",
    qualityBadgeVisibility: mockQualityBadgeVisibility,
    seekbarStyle: mockSeekbarStyle,
  }),
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: false,
    allowHeavyBlur: mockAllowHeavyBlur,
    allowShellAmbientMotion: false,
    preferLightweightMotion: mockPreferLightweightMotion,
    websiteMode: "default",
  }),
}));

vi.mock("@/lib/utils/performanceProfile", () => ({
  useTouchCapableDevice: () => inputCapabilityMocks.touchCapable,
}));

vi.mock("@/lib/ui/motion", () => ({
  getControlHover: () => undefined,
  getControlTap: () => undefined,
  getContentSwapVariants: () => ({}),
  getMotionProfile: () => ({
    duration: { instant: 0, fast: 0, base: 0 },
    ease: { swift: "linear", smooth: "linear" },
    spring: { shell: {}, control: {} },
  }),
  getPageTitleLayoutId: () => "title-layout",
  getSharedArtworkLayoutId: () => "artwork-layout",
}));

vi.mock("@/lib/utils/utils", () => ({
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(" "),
  formatDuration: (value: number) => `${value}s`,
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: {
      id: "track-1",
      title: "Basta Ya",
      artist: "The Marias",
      artists: [{ id: 1, name: "The Marias" }],
      artistId: 1,
      albumId: 10,
      coverUrl: "/cover.jpg",
      duration: 180,
      canvasColor: "18 80% 55%",
      explicit: false,
      audioQuality: "LOSSLESS",
    },
    playbackMode: "native",
    isPlaying: true,
    playbackSpeed: 1,
    shuffle: false,
    repeat: "off",
    volume: 0.7,
    showRightPanel: mockShowRightPanel,
    rightPanelTab: mockRightPanelTab,
    isLoading: mockIsLoading,
    togglePlay,
    next,
    previous,
    toggleShuffle,
    toggleRepeat,
    setVolume,
    seek,
    openRightPanel,
    toggleFullScreen,
  }),
  usePlayerTimeline: () => ({
    currentTime: mockTimelineCurrentTime,
    duration: mockTimelineDuration,
    pendingSeekTime: mockTimelinePendingSeekTime,
  }),
}));

describe("BottomPlayer", () => {
  beforeAll(() => {
    Object.defineProperty(window, "PointerEvent", {
      configurable: true,
      value: MouseEvent,
    });
  });

  beforeEach(() => {
    openRightPanel.mockReset();
    setVolume.mockReset();
    seek.mockReset();
    toggleLike.mockReset();
    togglePlay.mockReset();
    next.mockReset();
    previous.mockReset();
    toggleShuffle.mockReset();
    toggleRepeat.mockReset();
    toggleFullScreen.mockReset();
    mockTitleLineMode = "single";
    mockQualityBadgeVisibility = "show";
    mockSeekbarStyle = "visualizer";
    mockBottomPlayerStyle = "current";
    mockPreferLightweightMotion = false;
    inputCapabilityMocks.touchCapable = false;
    mockRightPanelStyle = "classic";
    mockAllowHeavyBlur = false;
    mockTimelineCurrentTime = 24;
    mockTimelineDuration = 180;
    mockTimelinePendingSeekTime = null;
    mockShowRightPanel = false;
    mockRightPanelTab = "queue";
    mockIsLoading = false;
    inputCapabilityMocks.touchCapable = false;
    triggerRightPanelHaptic.mockReset();
  });

  it("renders the inline player settings control", async () => {
    render(<BottomPlayer />);

    expect(await screen.findByTestId("player-settings")).toBeInTheDocument();
  });

  it("keeps the fullscreen artwork trigger keyboard accessible", () => {
    render(<BottomPlayer />);

    expect(screen.getByRole("button", { name: /open fullscreen player/i })).toBeInTheDocument();
  });

  it("wraps the now-playing cluster in a styled track context menu trigger", () => {
    render(<BottomPlayer />);

    expect(screen.getByTestId("bottom-player-track-context-menu")).toHaveAttribute(
      "data-content-class",
      expect.stringContaining("bottom-player-context-menu"),
    );
    expect(screen.getByTestId("bottom-player-context-trigger")).toBeInTheDocument();
  });

  it("keeps the desktop player shell isolated from main-content compositing", () => {
    const { container } = render(<BottomPlayer />);

    const shell = container.querySelector(".bottom-player-shell");
    expect(shell).not.toBeNull();
    expect(shell).toHaveClass("relative", "z-20", "isolate", "overflow-hidden");
    expect(shell).not.toHaveClass("h-[var(--desktop-player-height)]");
    expect(shell).not.toHaveAttribute("data-motion-layout");

    const ambientLayer = shell?.firstElementChild;
    expect(ambientLayer).not.toBeNull();
    expect(ambientLayer).toHaveClass("pointer-events-none", "absolute", "inset-0", "z-0", "overflow-hidden");
  });

  it("mirrors the right-panel artwork shell on black player chrome when blur is enabled", () => {
    mockBottomPlayerStyle = "black";
    mockRightPanelStyle = "artwork";
    mockAllowHeavyBlur = true;

    const { container } = render(<BottomPlayer />);

    expect(container.querySelector(".bottom-player-shell.bottom-player-shell-black")).toBeInTheDocument();
    expect(container.querySelector(".shell-artwork-wash")).toBeInTheDocument();
  });

  it("sizes the player body from its content instead of stretching the seek row", () => {
    const { container } = render(<BottomPlayer />);

    const body = screen.getByTestId("bottom-player-body");
    expect(body).toHaveClass("flex", "flex-col");
    expect(body).not.toHaveClass("h-full");

    const seekRow = container.querySelector('[aria-label="Seek playback position"]')?.parentElement?.parentElement;
    expect(seekRow).toHaveClass("shrink-0");
    expect(seekRow).not.toHaveClass("flex-1");
  });

  it("opens queue and lyrics panels from the bottom controls", () => {
    render(<BottomPlayer />);

    fireEvent.click(screen.getByRole("button", { name: /open queue/i }));
    fireEvent.click(screen.getByRole("button", { name: /open lyrics/i }));

    expect(triggerRightPanelHaptic).toHaveBeenNthCalledWith(1, "open");
    expect(triggerRightPanelHaptic).toHaveBeenNthCalledWith(2, "open");
    expect(openRightPanel).toHaveBeenCalledWith("queue");
    expect(openRightPanel).toHaveBeenCalledWith("lyrics");
  });

  it("keeps the active right-panel tab open when pressing its bottom-player button again", () => {
    mockShowRightPanel = true;
    mockRightPanelTab = "queue";

    render(<BottomPlayer />);

    fireEvent.click(screen.getByRole("button", { name: /open queue/i }));

    expect(triggerRightPanelHaptic).toHaveBeenCalledWith("open");
    expect(openRightPanel).toHaveBeenCalledWith("queue");
  });

  it("renders the desktop utility controls with accessible triggers", async () => {
    render(<BottomPlayer />);

    expect(screen.getByRole("button", { name: /player settings/i })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /open queue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open lyrics/i })).toBeInTheDocument();
  });

  it("wires the bottom transport and utility controls to player actions", () => {
    render(<BottomPlayer />);

    fireEvent.click(screen.getByRole("button", { name: /enable shuffle/i }));
    fireEvent.click(screen.getByRole("button", { name: /previous track/i }));
    fireEvent.click(screen.getByRole("button", { name: /pause playback/i }));
    fireEvent.click(screen.getByRole("button", { name: /next track/i }));
    fireEvent.click(screen.getByRole("button", { name: /enable repeat all/i }));
    fireEvent.click(screen.getByRole("button", { name: /like track/i }));
    fireEvent.click(screen.getByRole("button", { name: /mute/i }));

    expect(toggleShuffle).toHaveBeenCalledTimes(1);
    expect(previous).toHaveBeenCalledTimes(1);
    expect(togglePlay).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(toggleRepeat).toHaveBeenCalledTimes(1);
    expect(toggleLike).toHaveBeenCalledTimes(1);
    expect(setVolume).toHaveBeenCalledWith(0);
  });

  it("uses the same transport icon family as fullscreen mode", () => {
    render(<BottomPlayer />);

    expect(screen.getByRole("button", { name: /enable shuffle/i }).querySelector("svg")).toHaveClass(
      "lucide-shuffle",
      ...bottomPlayerTransportIconClassName.split(" "),
    );
    expect(screen.getByRole("button", { name: /previous track/i }).querySelector("svg")).toHaveClass(
      "lucide-skip-back",
      ...bottomPlayerSkipIconClassName.split(" "),
    );
    expect(screen.getByRole("button", { name: /pause playback/i }).querySelector("svg")).toHaveClass(
      "primary-transport-icon-pause",
      ...bottomPlayerPauseIconClassName.split(" "),
    );
    expect(screen.getByRole("button", { name: /next track/i }).querySelector("svg")).toHaveClass(
      "lucide-skip-forward",
      ...bottomPlayerSkipIconClassName.split(" "),
    );
    expect(screen.getByRole("button", { name: /enable repeat all/i }).querySelector("svg")).toHaveClass(
      "lucide-repeat",
      ...bottomPlayerTransportIconClassName.split(" "),
    );
  });

  it("shows loading feedback on the primary transport while playback is starting", () => {
    mockIsLoading = true;
    render(<BottomPlayer />);

    const button = screen.getByRole("button", { name: /pause playback/i });
    const busyIcon = button.querySelector(".primary-transport-icon-busy");

    expect(button).toHaveAttribute("aria-busy", "true");
    expect(busyIcon).not.toBeNull();
  });

  it("updates the playback volume from the desktop slider", () => {
    render(<BottomPlayer />);

    fireEvent.change(screen.getByRole("slider", { name: /^volume$/i }), {
      target: { value: "0.35" },
    });

    expect(setVolume).toHaveBeenCalledWith(0.35);
  });

  it("opens full screen when the artwork is clicked", () => {
    const { container } = render(<BottomPlayer />);

    const artworkButton = container.querySelector(".bottom-player-artwork-container");
    expect(artworkButton).not.toBeNull();

    fireEvent.click(artworkButton as HTMLElement);

    expect(toggleFullScreen).toHaveBeenCalledTimes(1);
  });

  it("opens full screen from an upward touch swipe on the player body", () => {
    inputCapabilityMocks.touchCapable = true;
    render(<BottomPlayer />);

    const body = screen.getByTestId("bottom-player-body");

    fireEvent.pointerDown(body, { pointerId: 7, pointerType: "touch", clientX: 180, clientY: 180 });
    fireEvent.pointerMove(body, { pointerId: 7, pointerType: "touch", clientX: 176, clientY: 88 });
    fireEvent.pointerUp(body, { pointerId: 7, pointerType: "touch", clientX: 176, clientY: 88 });

    expect(toggleFullScreen).toHaveBeenCalledTimes(1);
  });

  it("goes to the next track from a left swipe on the now-playing cluster", () => {
    inputCapabilityMocks.touchCapable = true;
    render(<BottomPlayer />);

    const nowPlayingCluster = screen.getByTestId("bottom-player-context-trigger");

    fireEvent.pointerDown(nowPlayingCluster, { pointerId: 8, pointerType: "touch", clientX: 220, clientY: 144 });
    fireEvent.pointerMove(nowPlayingCluster, { pointerId: 8, pointerType: "touch", clientX: 132, clientY: 150 });
    fireEvent.pointerUp(nowPlayingCluster, { pointerId: 8, pointerType: "touch", clientX: 132, clientY: 150 });

    expect(next).toHaveBeenCalledTimes(1);
    expect(previous).not.toHaveBeenCalled();
    expect(toggleFullScreen).not.toHaveBeenCalled();
  });

  it("goes to the previous track from a right swipe on the now-playing cluster", () => {
    inputCapabilityMocks.touchCapable = true;
    render(<BottomPlayer />);

    const nowPlayingCluster = screen.getByTestId("bottom-player-context-trigger");

    fireEvent.pointerDown(nowPlayingCluster, { pointerId: 9, pointerType: "touch", clientX: 132, clientY: 148 });
    fireEvent.pointerMove(nowPlayingCluster, { pointerId: 9, pointerType: "touch", clientX: 224, clientY: 154 });
    fireEvent.pointerUp(nowPlayingCluster, { pointerId: 9, pointerType: "touch", clientX: 224, clientY: 154 });

    expect(previous).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    expect(toggleFullScreen).not.toHaveBeenCalled();
  });

  it("keeps horizontal body swipes from changing tracks outside the now-playing cluster", () => {
    inputCapabilityMocks.touchCapable = true;
    render(<BottomPlayer />);

    const body = screen.getByTestId("bottom-player-body");

    fireEvent.pointerDown(body, { pointerId: 10, pointerType: "touch", clientX: 280, clientY: 180 });
    fireEvent.pointerMove(body, { pointerId: 10, pointerType: "touch", clientX: 190, clientY: 186 });
    fireEvent.pointerUp(body, { pointerId: 10, pointerType: "touch", clientX: 190, clientY: 186 });

    expect(next).not.toHaveBeenCalled();
    expect(previous).not.toHaveBeenCalled();
    expect(toggleFullScreen).not.toHaveBeenCalled();
  });

  it("scales the like control up when track titles can wrap to two lines", () => {
    mockTitleLineMode = "double";

    render(<BottomPlayer />);

    const likeButton = screen.getByRole("button", { name: /like track/i });
    expect(likeButton).toHaveClass("h-10", "w-10");
    expect(likeButton.querySelector("svg")).toHaveClass("h-[22px]", "w-[22px]");
  });

  it("drags the seekbar to update playback position", () => {
    render(<BottomPlayer />);

    const seekbar = screen.getByRole("slider", { name: /seek playback position/i });
    Object.defineProperty(seekbar, "getBoundingClientRect", {
      value: () => ({
        left: 100,
        top: 0,
        right: 300,
        bottom: 20,
        width: 200,
        height: 20,
        x: 100,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    fireEvent.pointerDown(seekbar, { button: 0, clientX: 150, pointerId: 1, pointerType: "mouse" });
    fireEvent.pointerMove(window, { clientX: 250, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 250, pointerId: 1 });

    expect(seek).toHaveBeenCalledTimes(1);
    expect(seek).toHaveBeenCalledWith(135);
  });

  it("keeps the shell progress synced to the latest playback timeline", () => {
    const { container, rerender } = render(<BottomPlayer />);
    const shell = container.querySelector(".bottom-player-shell") as HTMLElement;

    expect(shell.style.getPropertyValue("--player-progress")).toBe("13.333333333333334%");

    mockTimelineCurrentTime = 90;
    rerender(<BottomPlayer />);

    expect(shell.style.getPropertyValue("--player-progress")).toBe("50%");
  });

  it("prefers pending seek time so the bottom progress stays aligned while scrubbing", () => {
    const { container, rerender } = render(<BottomPlayer />);
    const shell = container.querySelector(".bottom-player-shell") as HTMLElement;

    mockTimelinePendingSeekTime = 135;
    rerender(<BottomPlayer />);

    expect(shell.style.getPropertyValue("--player-progress")).toBe("75%");
  });

  it("keeps the desktop visualizer seekbar on touch devices", () => {
    inputCapabilityMocks.touchCapable = true;

    const { container } = render(<BottomPlayer />);

    expect(screen.getByText("Visualizer")).toBeInTheDocument();
    expect(container.querySelector(".bottom-player-capsule-track")).toBeNull();
  });

  it("falls back to the lightweight capsule seekbar when lightweight motion is enabled", () => {
    mockPreferLightweightMotion = true;

    const { container } = render(<BottomPlayer />);

    expect(screen.queryByText("Visualizer")).not.toBeInTheDocument();
    expect(container.querySelector(".bottom-player-capsule-track")).toBeInTheDocument();
  });

  it("keeps the desktop visualizer seekbar on touch-tablet layouts even when lightweight motion is enabled", () => {
    mockPreferLightweightMotion = true;

    const { container } = render(<BottomPlayer touchTabletViewport />);

    expect(screen.getByText("Visualizer")).toBeInTheDocument();
    expect(container.querySelector(".bottom-player-capsule-track")).toBeNull();
  });

  it("shows the quality badge when the setting is enabled", () => {
    render(<BottomPlayer />);

    expect(screen.getByText("Lossless")).toBeInTheDocument();
  });

  it("hides the quality badge when the setting is disabled", () => {
    mockQualityBadgeVisibility = "hide";

    render(<BottomPlayer />);

    expect(screen.queryByText("Lossless")).not.toBeInTheDocument();
  });

  it("uses the capsule seekbar when the setting is enabled", () => {
    mockSeekbarStyle = "capsule";
    const { container } = render(<BottomPlayer />);

    expect(container.querySelector(".bottom-player-seek-row-capsule")).toBeInTheDocument();
  });

  it("uses the Google Material seekbar when the setting is enabled", () => {
    mockSeekbarStyle = "material";
    const { container } = render(<BottomPlayer />);

    expect(container.querySelector(".bottom-player-seek-row-material")).toBeInTheDocument();
  });

  it("trims low-priority chrome in snapped windows", () => {
    const { container } = render(<BottomPlayer shellWidthMode="half" />);

    expect(screen.queryByText("Lossless")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /player settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /connect device/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable shuffle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable repeat all/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open queue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open lyrics/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /^volume$/i })).toBeInTheDocument();

    const grid = container.querySelector(".bottom-player-grid");
    expect(grid).toBeInTheDocument();
    expect(container.querySelector(".bottom-player-primary-cluster")).toBeNull();
  });

  it("uses the regular snapped-shell layout on touch devices too", () => {
    inputCapabilityMocks.touchCapable = true;
    const { container } = render(<BottomPlayer shellWidthMode="half" />);

    expect(screen.queryByText("Lossless")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /player settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable shuffle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable repeat all/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open queue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open lyrics/i })).toBeInTheDocument();
    expect(container.querySelector(".bottom-player-seek-row")).not.toHaveClass("flex-col");
  });

  it("keeps core playback controls available in the tightest snapped layout", () => {
    render(<BottomPlayer shellWidthMode="quarter" />);

    expect(screen.queryByText("Lossless")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /player settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /connect device/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable shuffle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /enable repeat all/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /previous track/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /pause playback/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next track/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open queue/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open lyrics/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /^volume$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mute/i })).toBeInTheDocument();
  });
});
