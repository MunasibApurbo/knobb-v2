import type { ButtonHTMLAttributes, ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { RightPanel } from "@/components/shell/RightPanel";

const sharedVideoElement = document.createElement("video");
const inputCapabilityMocks = vi.hoisted(() => ({
  touchCapable: false,
}));
const rightPanelTestState = vi.hoisted(() => ({
  playbackMode: "native" as "native" | "youtube-embed",
  rightPanelTab: "queue" as "queue" | "lyrics",
  toggleRightPanel: vi.fn(),
  openRightPanel: vi.fn(),
  setRightPanelTab: vi.fn(),
  toggleFullScreen: vi.fn(),
  currentTrack: {
    id: "video-1",
    title: "Video Track",
    artist: "Artist",
    artists: [{ id: 1, name: "Artist" }],
    artistId: 1,
    coverUrl: "/cover.jpg",
    duration: 245,
    source: "tidal" as const,
    isVideo: true,
  },
  queue: [] as Array<{
    id: string;
    title: string;
    artist: string;
    artists?: Array<{ id: number; name: string }>;
    artistId?: number;
    coverUrl: string;
    duration: number;
    source: "tidal" | "youtube-music";
    isVideo?: boolean;
  }>,
  preloadLyricsForTrack: vi.fn(),
  removeFromQueue: vi.fn(),
  attachMediaElementToHost: vi.fn((host: HTMLElement) => {
    host.appendChild(sharedVideoElement);
  }),
  isMediaElementAttachedToHost: vi.fn((host: HTMLElement) => sharedVideoElement.parentElement === host),
  returnMediaElementToGlobalHost: vi.fn(),
  embedAttachHost: vi.fn(),
  embedIsAttachedToHost: vi.fn(() => false),
  embedReturnToGlobalHost: vi.fn(),
}));
const { triggerRightPanelHaptic } = vi.hoisted(() => ({
  triggerRightPanelHaptic: vi.fn(),
}));

let readyStateValue = 4;
let videoWidthValue = 1920;
let videoHeightValue = 1080;
Object.defineProperty(sharedVideoElement, "readyState", {
  configurable: true,
  get: () => readyStateValue,
});
Object.defineProperty(sharedVideoElement, "videoWidth", {
  configurable: true,
  get: () => videoWidthValue,
});
Object.defineProperty(sharedVideoElement, "videoHeight", {
  configurable: true,
  get: () => videoHeightValue,
});

vi.mock("framer-motion", async () => {
  const React = await import("react");

  const createMockMotionComponent = (tag: keyof JSX.IntrinsicElements) =>
    React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(function MockMotionComponent(
      { children, ...props },
      ref,
    ) {
      const { animate, exit, initial, layout, layoutId, transition, variants, ...domProps } = props as Record<string, unknown>;
      void animate;
      void exit;
      void initial;
      void layout;
      void layoutId;
      void transition;
      void variants;
      return React.createElement(tag, { ...domProps, ref }, children);
    });

  return {
    motion: {
      div: createMockMotionComponent("div"),
      button: createMockMotionComponent("button"),
      h3: createMockMotionComponent("h3"),
      p: createMockMotionComponent("p"),
    },
  };
});

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props}>{children}</button>
  ),
}));

vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children, className }: { children: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock("@/components/artist/ArtistLink", () => ({
  ArtistLink: ({ name }: { name: string }) => <span>{name}</span>,
}));

vi.mock("@/components/context-menu/TrackContextMenu", () => ({
  TrackContextMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/context-menu/TrackOptionsMenu", () => ({
  TrackOptionsMenu: () => <button type="button">Options</button>,
}));

vi.mock("@/lib/ui/haptics", () => ({
  triggerRightPanelHaptic,
}));

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    rightPanelStyle: "artwork",
    lyricsSyncMode: "follow",
  }),
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    allowHeavyBlur: true,
    allowShellAmbientMotion: false,
    motionEnabled: true,
    preferLightweightMotion: false,
    websiteMode: "roundish",
  }),
}));

vi.mock("@/lib/utils/performanceProfile", () => ({
  useTouchCapableDevice: () => inputCapabilityMocks.touchCapable,
}));

vi.mock("@/lib/ui/motion", () => ({
  getMotionProfile: () => ({
    spring: {
      control: {},
    },
  }),
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: rightPanelTestState.currentTrack,
    playbackMode: rightPanelTestState.playbackMode,
    toggleRightPanel: rightPanelTestState.toggleRightPanel,
    openRightPanel: rightPanelTestState.openRightPanel,
    setRightPanelTab: rightPanelTestState.setRightPanelTab,
    rightPanelTab: rightPanelTestState.rightPanelTab,
    isPlaying: true,
    queue: rightPanelTestState.queue,
    play: vi.fn(),
    reorderQueue: vi.fn(),
    removeFromQueue: rightPanelTestState.removeFromQueue,
    seek: vi.fn(),
    toggleFullScreen: rightPanelTestState.toggleFullScreen,
  }),
  usePlayerTimeline: () => ({
    currentTime: 30,
    duration: 245,
  }),
}));

vi.mock("@/lib/utils/lyricsPanelData", () => ({
  preloadLyricsForTrack: rightPanelTestState.preloadLyricsForTrack,
}));

vi.mock("@/lib/utils/utils", () => ({
  formatDuration: (value: number) => `${value}s`,
}));

vi.mock("@/lib/audio/audioEngine", () => ({
  getAudioEngine: () => ({
    getMediaElement: () => sharedVideoElement,
    attachMediaElementToHost: rightPanelTestState.attachMediaElementToHost,
    isMediaElementAttachedToHost: rightPanelTestState.isMediaElementAttachedToHost,
    returnMediaElementToGlobalHost: rightPanelTestState.returnMediaElementToGlobalHost,
  }),
}));

vi.mock("@/lib/audio/youtubeEmbedManager", () => ({
  getYoutubeEmbedManager: () => ({
    attachHost: rightPanelTestState.embedAttachHost,
    isAttachedToHost: rightPanelTestState.embedIsAttachedToHost,
    returnToGlobalHost: rightPanelTestState.embedReturnToGlobalHost,
  }),
}));

describe("RightPanel", () => {
  beforeAll(() => {
    Object.defineProperty(window, "PointerEvent", {
      configurable: true,
      value: MouseEvent,
    });
  });

  beforeEach(() => {
    readyStateValue = 4;
    videoWidthValue = 1920;
    videoHeightValue = 1080;
    rightPanelTestState.playbackMode = "native";
    rightPanelTestState.rightPanelTab = "queue";
    inputCapabilityMocks.touchCapable = false;
    rightPanelTestState.toggleRightPanel.mockReset();
    rightPanelTestState.openRightPanel.mockReset();
    rightPanelTestState.setRightPanelTab.mockReset();
    rightPanelTestState.toggleFullScreen.mockReset();
    rightPanelTestState.currentTrack = {
      id: "video-1",
      title: "Video Track",
      artist: "Artist",
      artists: [{ id: 1, name: "Artist" }],
      artistId: 1,
      coverUrl: "/cover.jpg",
      duration: 245,
      source: "tidal",
      isVideo: true,
    };
    rightPanelTestState.queue = [
      rightPanelTestState.currentTrack,
      {
        id: "track-2",
        title: "Next Song",
        artist: "Another Artist",
        artists: [{ id: 2, name: "Another Artist" }],
        artistId: 2,
        coverUrl: "/next-cover.jpg",
        duration: 198,
        source: "tidal",
        isVideo: false,
      },
    ];
    rightPanelTestState.preloadLyricsForTrack.mockReset();
    rightPanelTestState.removeFromQueue.mockReset();
    rightPanelTestState.attachMediaElementToHost.mockClear();
    rightPanelTestState.isMediaElementAttachedToHost.mockClear();
    rightPanelTestState.returnMediaElementToGlobalHost.mockClear();
    rightPanelTestState.embedAttachHost.mockClear();
    rightPanelTestState.embedIsAttachedToHost.mockClear();
    rightPanelTestState.embedReturnToGlobalHost.mockClear();
    triggerRightPanelHaptic.mockReset();
    sharedVideoElement.className = "";
    sharedVideoElement.poster = "";
    sharedVideoElement.remove();
    sharedVideoElement.removeAttribute("muted");
    sharedVideoElement.muted = false;
  });

  it("reuses the active engine video element instead of creating a second muted preview", async () => {
    const { container } = render(<RightPanel />);

    await waitFor(() => {
      expect(container.querySelector(".right-panel-artwork video")).toBe(sharedVideoElement);
    });

    expect(sharedVideoElement).toHaveClass("pointer-events-none", "h-full", "w-full", "bg-black", "object-contain");
    expect(sharedVideoElement.poster).toContain("/cover.jpg");
    expect(sharedVideoElement.muted).toBe(false);
    expect(sharedVideoElement.hasAttribute("muted")).toBe(false);
    expect(container.querySelector(".right-panel-artwork .pointer-events-none.relative.h-full.w-full.bg-black")).toBeInTheDocument();
  });

  it("keeps the fullscreen artwork trigger keyboard accessible", () => {
    render(<RightPanel />);

    expect(screen.getByRole("button", { name: /open full screen player/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /close now playing panel/i })).toBeInTheDocument();
    expect(document.querySelector(".right-panel-shell-artwork-wash")).toBeInTheDocument();
  });

  it("fires a close haptic when the panel close control is pressed", () => {
    render(<RightPanel />);

    fireEvent.click(screen.getByRole("button", { name: /close now playing panel/i }));

    expect(triggerRightPanelHaptic).toHaveBeenCalledWith("close");
    expect(rightPanelTestState.toggleRightPanel).toHaveBeenCalledTimes(1);
  });

  it("keeps the shared video mounted without showing a buffering badge", async () => {
    const { container } = render(<RightPanel />);

    await waitFor(() => {
      expect(container.querySelector(".right-panel-artwork video")).toBe(sharedVideoElement);
    });

    act(() => {
      readyStateValue = 1;
      sharedVideoElement.dispatchEvent(new Event("waiting"));
    });

    expect(container.textContent).not.toContain("Buffering video");

    act(() => {
      readyStateValue = 4;
      sharedVideoElement.dispatchEvent(new Event("canplay"));
    });

    expect(container.querySelector(".right-panel-artwork video")).toBe(sharedVideoElement);
  });

  it("keeps artwork visible over the host until a real video frame is ready", async () => {
    readyStateValue = 0;
    videoWidthValue = 0;
    videoHeightValue = 0;

    const { container } = render(<RightPanel />);

    await waitFor(() => {
      expect(container.querySelector(".right-panel-artwork video")).toBe(sharedVideoElement);
    });

    const fallbackArtwork = container.querySelector('.right-panel-artwork img[aria-hidden="true"]');
    expect(fallbackArtwork).toHaveClass("opacity-100");

    act(() => {
      readyStateValue = 4;
      videoWidthValue = 1920;
      videoHeightValue = 1080;
      sharedVideoElement.dispatchEvent(new Event("loadeddata"));
      sharedVideoElement.dispatchEvent(new Event("canplay"));
    });

    expect(fallbackArtwork).toHaveClass("opacity-0");
  });

  it("does not preload lyrics while the queue tab is showing", async () => {
    render(<RightPanel />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(rightPanelTestState.preloadLyricsForTrack).not.toHaveBeenCalled();
  });

  it("preloads lyrics only after the lyrics tab is opened", async () => {
    rightPanelTestState.rightPanelTab = "lyrics";

    render(<RightPanel />);

    await waitFor(() => {
      expect(rightPanelTestState.preloadLyricsForTrack).toHaveBeenCalledTimes(1);
    });
  });

  it("shows touch-only tab switcher controls in overlay mode and lets them change tabs", () => {
    inputCapabilityMocks.touchCapable = true;
    rightPanelTestState.rightPanelTab = "queue";

    render(<RightPanel presentation="overlay" />);

    fireEvent.click(screen.getByRole("button", { name: /show lyrics panel/i }));

    expect(screen.getByRole("button", { name: /show queue panel/i })).toBeInTheDocument();
    expect(rightPanelTestState.setRightPanelTab).toHaveBeenCalledWith("lyrics");
  });

  it("keeps the docked panel free of the touch-only tab switcher", () => {
    inputCapabilityMocks.touchCapable = true;

    render(<RightPanel />);

    expect(screen.queryByRole("button", { name: /show lyrics panel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /show queue panel/i })).not.toBeInTheDocument();
  });

  it("keeps queue rows free of swipe hints and action buttons on touch devices", () => {
    inputCapabilityMocks.touchCapable = true;

    render(<RightPanel presentation="overlay" />);

    expect(screen.queryByText("Swipe songs left for actions.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add next song to a playlist/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove next song from queue/i })).not.toBeInTheDocument();
  });

  it("uses the right-panel surface treatment for queue rows", () => {
    render(<RightPanel />);

    const nextSongRow = screen.getByText("Next Song").closest(".right-panel-row");
    const nextSongArtwork = nextSongRow?.querySelector("img");

    expect(nextSongRow).not.toHaveClass("menu-sweep-row");
    expect(nextSongRow).not.toHaveClass("menu-sweep-hover");
    expect(nextSongRow).toHaveClass("overflow-hidden");
    expect(nextSongRow).toHaveClass("right-panel-row-readable");
    expect(nextSongArtwork).toHaveClass("force-round-artwork");
    expect(nextSongArtwork).toHaveClass("h-11");
    expect(nextSongArtwork).toHaveClass("w-11");
  });

  it("attaches the YouTube embed host instead of reusing the native video element in embed mode", async () => {
    rightPanelTestState.playbackMode = "youtube-embed";
    rightPanelTestState.currentTrack = {
      ...rightPanelTestState.currentTrack,
      source: "youtube-music",
      sourceId: "video-1",
    };
    rightPanelTestState.embedIsAttachedToHost.mockReturnValue(true);

    const { unmount } = render(<RightPanel />);

    await waitFor(() => {
      expect(rightPanelTestState.embedAttachHost).toHaveBeenCalledTimes(1);
    });

    expect(rightPanelTestState.attachMediaElementToHost).not.toHaveBeenCalled();
    expect(rightPanelTestState.embedAttachHost.mock.calls[0]?.[0]).toBeInstanceOf(HTMLDivElement);

    unmount();

    expect(rightPanelTestState.embedReturnToGlobalHost).toHaveBeenCalledTimes(1);
  });

  it("keeps audio-only YouTube tracks on artwork in the right panel to avoid disrupting playback", () => {
    rightPanelTestState.playbackMode = "youtube-embed";
    rightPanelTestState.currentTrack = {
      ...rightPanelTestState.currentTrack,
      id: "yt-audio-1",
      title: "YT Audio Track",
      source: "youtube-music",
      sourceId: "yt-audio-1",
      isVideo: false,
    };
    const { container } = render(<RightPanel />);

    expect(rightPanelTestState.embedAttachHost).not.toHaveBeenCalled();
    expect(container.querySelector(".right-panel-artwork")).toHaveClass("aspect-square");
    expect(rightPanelTestState.attachMediaElementToHost).not.toHaveBeenCalled();
  });

  it("does not return the video to the global host if another surface already claimed it", async () => {
    const { container, unmount } = render(<RightPanel />);

    await waitFor(() => {
      expect(container.querySelector(".right-panel-artwork video")).toBe(sharedVideoElement);
    });

    const nextHost = document.createElement("div");
    nextHost.appendChild(sharedVideoElement);

    unmount();

    expect(rightPanelTestState.returnMediaElementToGlobalHost).not.toHaveBeenCalled();
  });
});
