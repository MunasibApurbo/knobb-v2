import { describe, expect, it, vi } from "vitest";

describe("youtubeEmbedManager", () => {
  it("restores playback after returning a playing player to the global host", async () => {
    vi.useFakeTimers();
    vi.resetModules();

    const { getYoutubeEmbedManager } = await import("@/lib/audio/youtubeEmbedManager");
    const manager = getYoutubeEmbedManager() as unknown as {
      globalHost: HTMLDivElement | null;
      mountNode: HTMLDivElement | null;
      player: {
        getPlayerState: ReturnType<typeof vi.fn>;
        playVideo: ReturnType<typeof vi.fn>;
      } | null;
      startProgressUpdates: ReturnType<typeof vi.fn>;
      returnToGlobalHost: () => void;
    };

    const visibleHost = document.createElement("div");
    document.body.appendChild(visibleHost);

    const mountNode = manager.mountNode ?? document.createElement("div");
    const globalHost = manager.globalHost ?? document.createElement("div");
    manager.mountNode = mountNode;
    manager.globalHost = globalHost;
    visibleHost.appendChild(mountNode);

    const getPlayerState = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(2);
    const playVideo = vi.fn();

    manager.player = {
      getPlayerState,
      playVideo,
    };
    manager.startProgressUpdates = vi.fn();

    manager.returnToGlobalHost();
    await vi.advanceTimersByTimeAsync(0);

    expect(globalHost.contains(mountNode)).toBe(true);
    expect(playVideo).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it("keeps the active player intact when moving from the hidden host into a visible host", async () => {
    vi.useFakeTimers();
    vi.resetModules();

    const { getYoutubeEmbedManager } = await import("@/lib/audio/youtubeEmbedManager");
    const manager = getYoutubeEmbedManager() as unknown as {
      globalHost: HTMLDivElement | null;
      mountNode: HTMLDivElement | null;
      player: {
        getPlayerState: ReturnType<typeof vi.fn>;
        playVideo: ReturnType<typeof vi.fn>;
      } | null;
      queueIframeLayoutSync: ReturnType<typeof vi.fn>;
      syncIframeLayout: ReturnType<typeof vi.fn>;
      attachHost: (host: HTMLElement) => void;
    };

    const visibleHost = document.createElement("div");
    visibleHost.style.width = "640px";
    visibleHost.style.height = "360px";
    document.body.appendChild(visibleHost);

    const mountNode = manager.mountNode ?? document.createElement("div");
    const globalHost = manager.globalHost ?? document.createElement("div");
    manager.mountNode = mountNode;
    manager.globalHost = globalHost;
    globalHost.appendChild(mountNode);

    const playVideo = vi.fn();
    manager.player = {
      getPlayerState: vi.fn(() => 1),
      playVideo,
    };
    manager.syncIframeLayout = vi.fn();
    manager.queueIframeLayoutSync = vi.fn();

    manager.attachHost(visibleHost);
    await vi.advanceTimersByTimeAsync(0);

    expect(visibleHost.contains(mountNode)).toBe(true);
    expect(playVideo).not.toHaveBeenCalled();
    expect(manager.syncIframeLayout).toHaveBeenCalledTimes(1);
    expect(manager.queueIframeLayoutSync).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it("treats the hidden host as ready when it already has a measurable frame", async () => {
    vi.resetModules();

    const { getYoutubeEmbedManager } = await import("@/lib/audio/youtubeEmbedManager");
    const manager = getYoutubeEmbedManager() as unknown as {
      globalHost: HTMLDivElement | null;
      mountNode: HTMLDivElement | null;
      waitForVisibleHost: (timeoutMs?: number) => Promise<void>;
    };

    const mountNode = manager.mountNode ?? document.createElement("div");
    const globalHost = manager.globalHost ?? document.createElement("div");
    manager.mountNode = mountNode;
    manager.globalHost = globalHost;
    globalHost.appendChild(mountNode);

    vi.spyOn(globalHost, "getBoundingClientRect").mockReturnValue({
      bottom: 240,
      height: 240,
      left: 0,
      right: 320,
      top: 0,
      width: 320,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    await expect(manager.waitForVisibleHost(0)).resolves.toBeUndefined();
  });

  it("resets safely when the current player does not expose stopVideo yet", async () => {
    vi.resetModules();

    const { getYoutubeEmbedManager } = await import("@/lib/audio/youtubeEmbedManager");
    const manager = getYoutubeEmbedManager() as unknown as {
      player: {
        pauseVideo?: ReturnType<typeof vi.fn>;
        stopVideo?: ReturnType<typeof vi.fn>;
      } | null;
      reset: () => void;
    };

    const pauseVideo = vi.fn();
    manager.player = {
      pauseVideo,
    };

    expect(() => manager.reset()).not.toThrow();
    expect(pauseVideo).toHaveBeenCalledTimes(1);
  });
});
