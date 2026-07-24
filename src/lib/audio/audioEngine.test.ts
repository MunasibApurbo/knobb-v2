import { beforeEach, describe, expect, it, vi } from "vitest";

import { AudioEngine } from "@/lib/audio/audioEngine";

const dashJsMocks = vi.hoisted(() => ({
  create: vi.fn(),
}));

vi.mock("dashjs", () => ({
  MediaPlayer: () => ({
    create: dashJsMocks.create,
  }),
}));

class FakeAudio extends EventTarget {
  crossOrigin = "";
  preload = "";
  src = "";
  volume = 1;
  playbackRate = 1;
  currentTime = 0;
  duration = 0;
  paused = true;
  readyState = 4;
  error: { code: number; message?: string } | null = null;
  preservesPitch = true;
  className = "";
  controls = false;
  playsInline = true;
  muted = false;
  poster = "";
  parentElement: { replaceChild?: (nextChild: FakeAudio, currentChild: FakeAudio) => void } | null = null;
  style = {
    cssText: "",
  };

  async play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
    this.dispatchEvent(new Event("playing"));
  }

  pause() {
    const wasPaused = this.paused;
    this.paused = true;
    if (!wasPaused) {
      this.dispatchEvent(new Event("pause"));
    }
  }

  load() {
    this.dispatchEvent(new Event("loadstart"));
  }
}

function createGainNode() {
  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: {
      value: 1,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      setValueCurveAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    },
  };
}

class FakeAudioContext {
  state: "running" | "suspended" | "closed" = "running";
  currentTime = 0;
  destination = { connect: vi.fn(), disconnect: vi.fn() };
  createMediaElementSource = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
  createAnalyser = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    fftSize: 2048,
    smoothingTimeConstant: 0.8,
    frequencyBinCount: 32,
    getByteFrequencyData: vi.fn(),
    getByteTimeDomainData: vi.fn(),
  }));
  createGain = vi.fn(() => createGainNode());
  createDynamicsCompressor = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    threshold: { value: 0 },
    knee: { value: 0 },
    ratio: { value: 0 },
    attack: { value: 0 },
    release: { value: 0 },
  }));
  createBiquadFilter = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
    type: "peaking",
    frequency: { value: 0 },
    Q: { value: 0 },
    gain: { value: 0 },
  }));
  createChannelSplitter = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
  createChannelMerger = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
}

describe("AudioEngine", () => {
  function createDashPlayerMock() {
    return {
      attachSource: vi.fn(),
      getBitrateInfoListFor: vi.fn(),
      initialize: vi.fn(),
      reset: vi.fn(),
      seek: vi.fn(),
      setAutoSwitchQualityFor: vi.fn(),
      setPlaybackRate: vi.fn(),
      setQualityFor: vi.fn(),
      updateSettings: vi.fn(),
    };
  }

  function mockNavigatorPlatform(platform: string, userAgent: string, maxTouchPoints: number) {
    Object.defineProperty(window.navigator, "platform", {
      configurable: true,
      value: platform,
    });
    Object.defineProperty(window.navigator, "userAgent", {
      configurable: true,
      value: userAgent,
    });
    Object.defineProperty(window.navigator, "maxTouchPoints", {
      configurable: true,
      value: maxTouchPoints,
    });
  }

  beforeEach(() => {
    vi.stubGlobal("Audio", FakeAudio as unknown as typeof Audio);
    vi.stubGlobal("AudioContext", FakeAudioContext as unknown as typeof AudioContext);
    dashJsMocks.create.mockReset();
    dashJsMocks.create.mockImplementation(() => createDashPlayerMock());
    mockNavigatorPlatform("MacIntel", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0);

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      if (tagName === "video" || tagName === "audio") {
        const mediaElement = new FakeAudio() as FakeAudio & { tagName?: string; nodeName?: string };
        mediaElement.tagName = tagName.toUpperCase();
        mediaElement.nodeName = tagName.toUpperCase();
        return mediaElement as unknown as HTMLElement;
      }
      return originalCreateElement(tagName, options);
    });
  });

  it("keeps ended events active while a crossfade request is still pending", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const onCrossfade = vi.fn();
    const onEnded = vi.fn();

    engine.on("crossfade", onCrossfade);
    engine.on("ended", onEnded);
    engine.setCrossfadeDuration(4);

    primary.duration = 120;
    primary.currentTime = 117;
    primary.paused = false;

    (engine as unknown as { checkCrossfade: () => void }).checkCrossfade();

    expect(onCrossfade).toHaveBeenCalledTimes(1);
    expect((engine as unknown as { isCrossfading: boolean }).isCrossfading).toBe(false);
    expect((engine as unknown as { crossfadeRequested: boolean }).crossfadeRequested).toBe(true);

    primary.dispatchEvent(new Event("ended"));

    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("emits play when a crossfaded element becomes the primary audio element", () => {
    const engine = new AudioEngine();
    const onPlay = vi.fn();
    const startProgressUpdates = vi.spyOn(engine as unknown as { startProgressUpdates: () => void }, "startProgressUpdates");

    engine.on("play", onPlay);

    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    primary.paused = false;

    const crossfadeAudio = new FakeAudio();
    crossfadeAudio.paused = false;

    const crossfadeSource = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const crossfadeGainNode = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    };

    const internals = engine as unknown as {
      audioContext: FakeAudioContext | null;
      isCrossfading: boolean;
      crossfadeAudio: FakeAudio | null;
      crossfadeSource: typeof crossfadeSource | null;
      crossfadeGainNode: typeof crossfadeGainNode | null;
      gainNode: ReturnType<typeof createGainNode> | null;
      finalizeSwap: (replayGain: number, peak: number) => void;
    };

    internals.audioContext = new FakeAudioContext();
    internals.isCrossfading = true;
    internals.crossfadeAudio = crossfadeAudio;
    internals.crossfadeSource = crossfadeSource;
    internals.crossfadeGainNode = crossfadeGainNode;
    internals.gainNode = createGainNode();

    internals.finalizeSwap(0, 1);

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(startProgressUpdates).toHaveBeenCalledTimes(1);
    expect((engine as unknown as { audio: FakeAudio }).audio).toBe(crossfadeAudio);
    expect((engine as unknown as { isCrossfading: boolean }).isCrossfading).toBe(false);
  });

  it("keeps the incoming media element kind and host attachment when a crossfade swaps tracks", async () => {
    let engine: AudioEngine | null = null;

    try {
      engine = new AudioEngine();

      await engine.load({ url: "https://example.com/audio-track.mp3", type: "direct", mediaElementKind: "audio" }, 0, 1);

      const internals = engine as unknown as {
        audio: FakeAudio & { tagName?: string };
        audioContext: FakeAudioContext | null;
        analyser: ReturnType<FakeAudioContext["createAnalyser"]> | null;
        gainNode: ReturnType<typeof createGainNode> | null;
        masterGain: ReturnType<typeof createGainNode> | null;
        source: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } | null;
        connected: boolean;
        crossfadeAudio: (FakeAudio & { tagName?: string }) | null;
        primaryMediaElementKind: "audio" | "video";
        finalizeSwap: (replayGain: number, peak: number) => void;
      };
      const primary = internals.audio;
      const host = {
        firstChild: primary,
        replaceChild: vi.fn((nextChild: FakeAudio, currentChild: FakeAudio) => {
          host.firstChild = nextChild;
          nextChild.parentElement = host;
          currentChild.parentElement = null;
        }),
      };

      primary.className = "pointer-events-none h-full w-full bg-black object-contain";
      primary.style.cssText = "position:absolute;inset:0;";
      primary.parentElement = host;
      primary.paused = false;

      internals.audioContext = new FakeAudioContext();
      internals.analyser = internals.audioContext.createAnalyser();
      internals.gainNode = createGainNode();
      internals.masterGain = createGainNode();
      internals.source = { connect: vi.fn(), disconnect: vi.fn() };
      internals.connected = true;
      engine.setCrossfadeDuration(1);

      const crossfadePromise = engine.crossfadeInto(
        { url: "https://example.com/video-track.mp4", type: "direct", mediaElementKind: "video" },
        0,
        1,
      );

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await crossfadePromise;

      expect(internals.crossfadeAudio?.tagName).toBe("VIDEO");

      internals.finalizeSwap(0, 1);

      const nextPrimary = engine.getMediaElement() as HTMLMediaElement & {
        tagName?: string;
        className?: string;
        style?: { cssText: string };
        parentElement?: typeof host | null;
      };

      expect(nextPrimary.tagName).toBe("VIDEO");
      expect(nextPrimary.className).toBe("pointer-events-none h-full w-full bg-black object-contain");
      expect(nextPrimary.style?.cssText).toBe("position:absolute;inset:0;");
      expect(nextPrimary.parentElement).toBe(host);
      expect(host.firstChild).toBe(nextPrimary);
      expect(host.replaceChild).toHaveBeenCalledTimes(1);
      expect(internals.primaryMediaElementKind).toBe("video");
    } finally {
      engine?.destroy();
    }
  });

  it("schedules a high-resolution equal-power envelope for smoother crossfades", async () => {
    let engine: AudioEngine | null = null;

    try {
      engine = new AudioEngine();

      await engine.load({ url: "https://example.com/current-track.mp3", type: "direct", mediaElementKind: "audio" }, 0, 1);

      const internals = engine as unknown as {
        audio: FakeAudio;
        audioContext: FakeAudioContext | null;
        analyser: ReturnType<FakeAudioContext["createAnalyser"]> | null;
        gainNode: ReturnType<typeof createGainNode> | null;
        masterGain: ReturnType<typeof createGainNode> | null;
        source: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } | null;
        connected: boolean;
        crossfadeAudio: FakeAudio | null;
        crossfadeGainNode: ReturnType<typeof createGainNode> | null;
      };

      internals.audio.paused = false;
      internals.audioContext = new FakeAudioContext();
      internals.analyser = internals.audioContext.createAnalyser();
      internals.gainNode = createGainNode();
      internals.masterGain = createGainNode();
      internals.source = { connect: vi.fn(), disconnect: vi.fn() };
      internals.connected = true;
      engine.setCrossfadeDuration(2);

      const crossfadePromise = engine.crossfadeInto(
        { url: "https://example.com/next-track.mp3", type: "direct", mediaElementKind: "audio" },
        -3,
        0.8,
      );

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await crossfadePromise;

      const fadeOutGain = internals.gainNode?.gain;
      const fadeInGain = internals.crossfadeGainNode?.gain;
      const expectedPeakGain = Math.min(Math.pow(10, -3 / 20), 1 / 0.8);
      const fadeOutCurve = fadeOutGain?.setValueCurveAtTime.mock.calls[0]?.[0] as Float32Array | undefined;
      const fadeInCurve = fadeInGain?.setValueCurveAtTime.mock.calls[0]?.[0] as Float32Array | undefined;

      expect(fadeOutGain?.cancelScheduledValues).toHaveBeenCalledWith(0);
      expect(fadeInGain?.cancelScheduledValues).toHaveBeenCalledWith(0);
      expect(fadeOutCurve).toBeInstanceOf(Float32Array);
      expect(fadeInCurve).toBeInstanceOf(Float32Array);
      if (!fadeOutCurve || !fadeInCurve) {
        throw new Error("Expected crossfade curves to be scheduled");
      }
      expect(fadeOutCurve.length).toBeGreaterThan(100);
      expect(fadeInCurve.length).toBeGreaterThan(100);
      expect(fadeOutCurve[1]).toBeGreaterThan(0.999);
      expect(fadeInCurve[1]).toBeLessThan(0.0001);
      expect(fadeOutCurve[Math.floor((fadeOutCurve.length - 1) / 2)]).toBeGreaterThan(0.7);
      expect(fadeOutCurve[Math.floor((fadeOutCurve.length - 1) / 2)]).toBeLessThan(0.72);
      expect(fadeInCurve[Math.floor((fadeInCurve.length - 1) / 2)]).toBeGreaterThan(0.7 * expectedPeakGain);
      expect(fadeInCurve[Math.floor((fadeInCurve.length - 1) / 2)]).toBeLessThan(0.72 * expectedPeakGain);
      expect(fadeOutCurve[fadeOutCurve.length - 2]).toBeLessThan(0.0001);
      expect(fadeInCurve[fadeInCurve.length - 2]).toBeGreaterThan(0.999 * expectedPeakGain);
      expect(fadeOutGain?.setValueAtTime).toHaveBeenLastCalledWith(0, 2);
      expect(fadeInGain?.setValueAtTime).toHaveBeenLastCalledWith(expectedPeakGain, 2);
    } finally {
      engine?.destroy();
    }
  });

  it("triggers crossfade from track duration metadata when media duration is unavailable", async () => {
    const engine = new AudioEngine();
    const onCrossfade = vi.fn();

    engine.on("crossfade", onCrossfade);
    engine.setCrossfadeDuration(4);
    await engine.load({
      duration: 180,
      url: "https://example.com/current-track.mp3",
      type: "direct",
      mediaElementKind: "audio",
    });

    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    primary.duration = Number.NaN;
    primary.currentTime = 176.25;
    primary.paused = false;

    (engine as unknown as { checkCrossfade: () => void }).checkCrossfade();

    expect(onCrossfade).toHaveBeenCalledTimes(1);
  });

  it("fades the current Web Audio track from its replay-gain target even when the AudioParam value is stale", async () => {
    let engine: AudioEngine | null = null;

    try {
      engine = new AudioEngine();
      const currentReplayGain = -6;
      const currentPeak = 1;

      await engine.load(
        { url: "https://example.com/current-track.mp3", type: "direct", mediaElementKind: "audio" },
        currentReplayGain,
        currentPeak,
      );

      const internals = engine as unknown as {
        audio: FakeAudio;
        audioContext: FakeAudioContext | null;
        analyser: ReturnType<FakeAudioContext["createAnalyser"]> | null;
        gainNode: ReturnType<typeof createGainNode> | null;
        masterGain: ReturnType<typeof createGainNode> | null;
        source: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } | null;
        connected: boolean;
        crossfadeAudio: FakeAudio | null;
      };

      internals.audio.paused = false;
      internals.audioContext = new FakeAudioContext();
      internals.analyser = internals.audioContext.createAnalyser();
      internals.gainNode = createGainNode();
      internals.gainNode.gain.value = 0;
      internals.masterGain = createGainNode();
      internals.source = { connect: vi.fn(), disconnect: vi.fn() };
      internals.connected = true;
      engine.setCrossfadeDuration(2);

      const crossfadePromise = engine.crossfadeInto(
        { url: "https://example.com/next-track.mp3", type: "direct", mediaElementKind: "audio" },
        0,
        1,
      );

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await crossfadePromise;

      const fadeOutCurve = internals.gainNode.gain.setValueCurveAtTime.mock.calls[0]?.[0] as Float32Array | undefined;
      const expectedCurrentGain = Math.pow(10, currentReplayGain / 20);

      expect(fadeOutCurve).toBeInstanceOf(Float32Array);
      expect(fadeOutCurve?.[0]).toBeCloseTo(expectedCurrentGain, 5);
      expect(internals.gainNode.gain.setValueAtTime).toHaveBeenCalledWith(expectedCurrentGain, 0);
    } finally {
      engine?.destroy();
    }
  });

  it("crossfades DASH streams instead of falling back to an abrupt load", async () => {
    vi.useFakeTimers();
    let engine: AudioEngine | null = null;

    try {
      engine = new AudioEngine();

      await engine.load({ url: "https://example.com/current-track.mp3", type: "direct", mediaElementKind: "audio" });

      const internals = engine as unknown as {
        audio: FakeAudio;
        audioContext: FakeAudioContext | null;
        analyser: ReturnType<FakeAudioContext["createAnalyser"]> | null;
        gainNode: ReturnType<typeof createGainNode> | null;
        masterGain: ReturnType<typeof createGainNode> | null;
        source: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } | null;
        connected: boolean;
        crossfadeAudio: FakeAudio | null;
        dashPlayer: ReturnType<typeof createDashPlayerMock> | null;
        dashSourceUrl: string | null;
        sourceVideoQualityPreference: "1080p" | null;
      };

      internals.audio.paused = false;
      internals.audioContext = new FakeAudioContext();
      internals.analyser = internals.audioContext.createAnalyser();
      internals.gainNode = createGainNode();
      internals.masterGain = createGainNode();
      internals.source = { connect: vi.fn(), disconnect: vi.fn() };
      internals.connected = true;
      engine.setCrossfadeDuration(1);

      const loadSpy = vi.spyOn(engine, "load");
      const dashPlayer = createDashPlayerMock();
      dashPlayer.getBitrateInfoListFor.mockReturnValue([
        { bitrate: 800_000, height: 480, qualityIndex: 0 },
        { bitrate: 2_500_000, height: 720, qualityIndex: 1 },
        { bitrate: 5_000_000, height: 1080, qualityIndex: 2 },
      ]);
      dashJsMocks.create.mockReturnValueOnce(dashPlayer);

      const crossfadePromise = engine.crossfadeInto(
        {
          url: "blob:https://example.com/dash-manifest",
          type: "dash",
          mediaElementKind: "audio",
          duration: 210,
          videoQualityPreference: "1080p",
        },
        0,
        1,
      );

      await vi.waitFor(() => {
        expect(dashPlayer.initialize).toHaveBeenCalledWith(internals.crossfadeAudio, "blob:https://example.com/dash-manifest", false);
      });

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await crossfadePromise;

      expect(loadSpy).not.toHaveBeenCalled();
      expect(internals.gainNode?.gain.setValueCurveAtTime).toHaveBeenCalled();
      expect(dashPlayer.setQualityFor).toHaveBeenCalledWith("video", 2, true);

      await vi.advanceTimersByTimeAsync(1100);

      expect(internals.dashPlayer).toBe(dashPlayer);
      expect(internals.dashSourceUrl).toBe("blob:https://example.com/dash-manifest");
      expect(internals.sourceVideoQualityPreference).toBe("1080p");
    } finally {
      vi.useRealTimers();
      engine?.destroy();
    }
  });

  it("bypasses Web Audio for iPad-class direct audio playback so background audio can continue", async () => {
    const engine = new AudioEngine();
    mockNavigatorPlatform(
      "MacIntel",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      5,
    );

    await engine.load({ url: "https://media.example.com/current-track.mp3", type: "direct", mediaElementKind: "audio" }, 0, 1);

    const internals = engine as unknown as {
      audioContext: FakeAudioContext | null;
      connected: boolean;
    };

    expect(internals.audioContext).toBeNull();
    expect(internals.connected).toBe(false);
  });

  it("still bypasses Web Audio for iPhone-class direct audio playback", async () => {
    const engine = new AudioEngine();
    mockNavigatorPlatform(
      "iPhone",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      5,
    );

    await engine.load({ url: "https://media.example.com/current-track.mp3", type: "direct", mediaElementKind: "audio" }, 0, 1);

    const internals = engine as unknown as {
      audioContext: FakeAudioContext | null;
      connected: boolean;
    };

    expect(internals.audioContext).toBeNull();
    expect(internals.connected).toBe(false);
  });

  it("bypasses Web Audio when a direct source opts out of CORS-backed processing", async () => {
    const engine = new AudioEngine();

    await engine.load({
      bypassWebAudio: true,
      mediaElementKind: "audio",
      type: "direct",
      url: "https://sp-pr-fa.audio.tidal.com/audio.flac",
    }, 0, 1);

    const internals = engine as unknown as {
      audio: FakeAudio;
      audioContext: FakeAudioContext | null;
      connected: boolean;
    };

    expect(internals.audio.crossOrigin).toBe("");
    expect(internals.audioContext).toBeNull();
    expect(internals.connected).toBe(false);
  });

  it("surfaces Web Audio hookup failures without pretending the source is connected", () => {
    const engine = new AudioEngine();
    const onError = vi.fn();

    engine.on("error", onError);

    const audioContext = new FakeAudioContext();
    audioContext.createMediaElementSource.mockImplementation(() => {
      throw new Error("mock connect failure");
    });

    const internals = engine as unknown as {
      audioContext: FakeAudioContext | null;
      gainNode: ReturnType<typeof createGainNode> | null;
      connected: boolean;
      connectSource: () => boolean;
    };

    internals.audioContext = audioContext;
    internals.gainNode = createGainNode();

    const connected = internals.connectSource();

    expect(connected).toBe(false);
    expect(internals.connected).toBe(false);
    expect(onError).toHaveBeenCalledWith("Web Audio effects unavailable: mock connect failure");
  });

  it("resumes a suspended audio context during playback warmup", async () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      audioContext: FakeAudioContext | null;
    };

    internals.audioContext = new FakeAudioContext();
    internals.audioContext.state = "suspended";
    const resumeSpy = internals.audioContext.resume;

    engine.preparePlayback();
    await Promise.resolve();

    expect(resumeSpy).toHaveBeenCalledTimes(1);
  });

  it("honors a source-level fixed video quality override before applying player quality settings", () => {
    const engine = new AudioEngine();
    const dashPlayer = {
      getBitrateInfoListFor: vi.fn(() => [
        { bitrate: 800_000, height: 480, qualityIndex: 0 },
        { bitrate: 2_500_000, height: 720, qualityIndex: 1 },
        { bitrate: 5_000_000, height: 1080, qualityIndex: 2 },
      ]),
      setAutoSwitchQualityFor: vi.fn(),
      updateSettings: vi.fn(),
      setQualityFor: vi.fn(),
    };

    const internals = engine as unknown as {
      applyVideoQualityPreference: () => void;
      dashPlayer: typeof dashPlayer | null;
      sourceVideoQualityPreference: "1080p" | null;
    };

    internals.dashPlayer = dashPlayer;
    internals.sourceVideoQualityPreference = "1080p";
    internals.applyVideoQualityPreference();

    expect(dashPlayer.setAutoSwitchQualityFor).toHaveBeenCalledWith("video", false);
    expect(dashPlayer.updateSettings).toHaveBeenCalledWith({
      streaming: {
        abr: {
          autoSwitchBitrate: {
            video: false,
          },
          initialBitrate: {
            video: 5000,
          },
          maxBitrate: {
            video: 5000,
          },
        },
      },
    });
    expect(dashPlayer.setQualityFor).toHaveBeenCalledWith("video", 2, true);
  });

  it("bypasses Web Audio hookup for direct googlevideo streams", async () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      audio: FakeAudio;
      connectSource: () => boolean;
      initAudioContext: () => void;
    };

    const connectSpy = vi.spyOn(internals, "connectSource").mockReturnValue(true);
    const initSpy = vi.spyOn(internals, "initAudioContext");

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    expect(initSpy).not.toHaveBeenCalled();
    expect(connectSpy).not.toHaveBeenCalled();
    expect(internals.audio.crossOrigin).toBe("");
  });

  it("does not reconnect direct googlevideo streams during play()", async () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      connectSource: () => boolean;
      initAudioContext: () => void;
      audio: FakeAudio;
    };

    const connectSpy = vi.spyOn(internals, "connectSource").mockReturnValue(true);
    const initSpy = vi.spyOn(internals, "initAudioContext");

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    connectSpy.mockClear();
    initSpy.mockClear();

    await engine.play();

    expect(initSpy).not.toHaveBeenCalled();
    expect(connectSpy).not.toHaveBeenCalled();
    expect(internals.audio.paused).toBe(false);
  });

  it("starts direct googlevideo playback muted before restoring audible output", async () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      audio: FakeAudio;
    };

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=18",
      type: "direct",
    });

    internals.audio.muted = false;
    internals.audio.volume = 0.8;

    const playSpy = vi.spyOn(internals.audio, "play").mockImplementation(async function (this: FakeAudio) {
      expect(this.muted).toBe(true);
      expect(this.volume).toBe(0);
      this.paused = false;
      this.dispatchEvent(new Event("play"));
      this.dispatchEvent(new Event("playing"));
    });

    await engine.play();

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(internals.audio.muted).toBe(false);
    expect(internals.audio.volume).toBe(0.8);
  });

  it("swaps audio-only sources onto an audio element", async () => {
    const engine = new AudioEngine();
    const originalPrimary = (engine as unknown as { audio: FakeAudio & HTMLElement }).audio;
    const createElementSpy = document.createElement as unknown as {
      mock: {
        calls: Array<[string, ElementCreationOptions | undefined]>;
      };
    };

    await engine.load({
      url: "https://example.com/audio/song.m4a",
      type: "direct",
      mediaElementKind: "audio",
    });

    const nextPrimary = (engine as unknown as { audio: FakeAudio & HTMLElement }).audio;

    expect(nextPrimary).not.toBe(originalPrimary);
    expect(createElementSpy.mock.calls.some(([tagName]) => tagName === "audio")).toBe(true);
  });

  it("skips the Web Audio hookup for audio-only iPad Safari playback", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    try {
      const engine = new AudioEngine();
      const internals = engine as unknown as {
        connectSource: () => boolean;
        initAudioContext: () => void;
      };

      const connectSpy = vi.spyOn(internals, "connectSource").mockReturnValue(true);
      const initSpy = vi.spyOn(internals, "initAudioContext");

      await engine.load({
        url: "https://example.com/audio/song.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      expect(initSpy).not.toHaveBeenCalled();
      expect(connectSpy).not.toHaveBeenCalled();
    } finally {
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
    }
  });

  it("keeps audio-only iPad Safari sources on the direct media path during play()", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    try {
      const engine = new AudioEngine();
      const internals = engine as unknown as {
        connectSource: () => boolean;
        initAudioContext: () => void;
        audio: FakeAudio;
      };

      const connectSpy = vi.spyOn(internals, "connectSource").mockReturnValue(true);
      const initSpy = vi.spyOn(internals, "initAudioContext");

      await engine.load({
        url: "https://example.com/audio/song.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      connectSpy.mockClear();
      initSpy.mockClear();

      await engine.play();

      expect(initSpy).not.toHaveBeenCalled();
      expect(connectSpy).not.toHaveBeenCalled();
      expect(internals.audio.paused).toBe(false);
    } finally {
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
    }
  });

  it("keeps Apple-touch audio sources on the direct path even when crossfade is enabled", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    try {
      const engine = new AudioEngine();
      engine.setCrossfadeDuration(4);

      await engine.load({
        url: "https://example.com/audio/song.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const internals = engine as unknown as {
        audioContext: FakeAudioContext | null;
        connected: boolean;
      };

      expect(internals.audioContext).toBeNull();
      expect(internals.connected).toBe(false);
    } finally {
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
    }
  });

  it("crossfades Apple-touch direct audio with media elements instead of Web Audio", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      engine.setCrossfadeDuration(1);
      await engine.load({
        url: "https://example.com/audio/current.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const primary = (engine as unknown as { audio: FakeAudio }).audio;
      engine.setVolume(0.8);
      primary.paused = false;

      const crossfadePromise = engine.crossfadeInto({
        url: "https://example.com/audio/next.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const internals = engine as unknown as {
        crossfadeAudio: FakeAudio | null;
        audio: FakeAudio;
      };

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1100);
      await crossfadePromise;

      expect(internals.audio).not.toBe(primary);
      expect(internals.audio.src).toBe("https://example.com/audio/next.m4a");
      expect(primary.paused).toBe(true);
      expect(internals.audio.volume).toBe(0.8);
    } finally {
      vi.useRealTimers();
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
    }
  });

  it("waits for Apple-touch media-element playback to start before fading out the outgoing track", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      engine.setCrossfadeDuration(1);
      await engine.load({
        url: "https://example.com/audio/current.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const primary = (engine as unknown as { audio: FakeAudio }).audio;
      engine.setVolume(0.8);
      primary.paused = false;

      const crossfadePromise = engine.crossfadeInto({
        url: "https://example.com/audio/next.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const internals = engine as unknown as {
        crossfadeAudio: FakeAudio | null;
      };

      expect(internals.crossfadeAudio).not.toBeNull();

      const delayedPlay = vi.fn(async function (this: FakeAudio) {
        this.paused = false;
        this.dispatchEvent(new Event("play"));
        window.setTimeout(() => {
          this.dispatchEvent(new Event("playing"));
        }, 200);
      });

      if (internals.crossfadeAudio) {
        internals.crossfadeAudio.play = delayedPlay;
        internals.crossfadeAudio.dispatchEvent(new Event("canplay"));
      }

      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(180);

      expect(primary.volume).toBe(0.8);
      expect(internals.crossfadeAudio?.volume).toBe(0);

      await vi.advanceTimersByTimeAsync(140);

      expect(primary.volume).toBeLessThan(0.8);
      expect(internals.crossfadeAudio?.volume).toBeGreaterThan(0);

      await vi.advanceTimersByTimeAsync(1100);
      await crossfadePromise;
    } finally {
      vi.useRealTimers();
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
    }
  });

  it("uses an equal-power envelope for Apple-touch media-element crossfades", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      engine.setCrossfadeDuration(1);
      await engine.load({
        url: "https://example.com/audio/current.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const primary = (engine as unknown as { audio: FakeAudio }).audio;
      engine.setVolume(0.8);
      primary.paused = false;

      const crossfadePromise = engine.crossfadeInto({
        url: "https://example.com/audio/next.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const internals = engine as unknown as {
        crossfadeAudio: FakeAudio | null;
      };

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(64);

      expect(primary.volume).toBeGreaterThan(0.79);
      expect(internals.crossfadeAudio?.volume ?? 1).toBeLessThan(0.01);

      await vi.advanceTimersByTimeAsync(496);

      expect(primary.volume).toBeGreaterThan(0.5);
      expect(primary.volume).toBeLessThan(0.62);
      expect(internals.crossfadeAudio?.volume ?? 0).toBeGreaterThan(0.5);
      expect(internals.crossfadeAudio?.volume ?? 0).toBeLessThan(0.62);

      await vi.advanceTimersByTimeAsync(700);
      await crossfadePromise;
    } finally {
      vi.useRealTimers();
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
    }
  });

  it("keeps volume changes proportional during Apple-touch media-element crossfades", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      engine.setCrossfadeDuration(1);
      engine.setVolume(0.8);
      await engine.load({
        url: "https://example.com/audio/current.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const primary = (engine as unknown as { audio: FakeAudio }).audio;
      primary.paused = false;

      const crossfadePromise = engine.crossfadeInto({
        url: "https://example.com/audio/next.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const internals = engine as unknown as {
        audio: FakeAudio;
        crossfadeAudio: FakeAudio | null;
      };

      internals.crossfadeAudio?.dispatchEvent(new Event("canplay"));
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(560);

      engine.setVolume(0.4);

      expect(primary.volume).toBeLessThanOrEqual(0.4);
      expect(internals.crossfadeAudio?.volume ?? 1).toBeLessThanOrEqual(0.4);

      await vi.advanceTimersByTimeAsync(700);
      await crossfadePromise;

      expect(internals.audio.volume).toBe(0.4);
    } finally {
      vi.useRealTimers();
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
    }
  });

  it("restores DASH playback position without attaching the source twice", async () => {
    const engine = new AudioEngine();
    const preloadSourceType = vi.spyOn(engine, "preloadSourceType").mockResolvedValue(undefined);
    const attachDashSource = vi.spyOn(engine as unknown as { attachDashSource: (url: string, startTime?: number) => Promise<void> }, "attachDashSource").mockResolvedValue(undefined);
    const seek = vi.spyOn(engine, "seek");

    await engine.restore({ url: "https://example.com/stream.mpd", type: "dash" }, 0, 1, 42);

    expect(preloadSourceType).toHaveBeenCalledWith("dash");
    expect(attachDashSource).toHaveBeenCalledTimes(1);
    expect(attachDashSource).toHaveBeenCalledWith("https://example.com/stream.mpd");
    expect(seek).toHaveBeenCalledWith(42);
  });

  it("seeks DASH playback back to the start when reloading the same stream URL", async () => {
    vi.useFakeTimers();

    const engine = new AudioEngine();
    const dashPlayer = {
      initialize: vi.fn(),
      attachSource: vi.fn(),
      reset: vi.fn(),
      seek: vi.fn(),
    };

    const internals = engine as unknown as {
      dashPlayer: typeof dashPlayer | null;
      dashSourceUrl: string | null;
      attachDashSource: (url: string, startTime?: number) => Promise<void>;
    };

    internals.dashPlayer = dashPlayer;
    internals.dashSourceUrl = "https://example.com/video.mpd";

    try {
      const attachPromise = internals.attachDashSource("https://example.com/video.mpd");
      await vi.runAllTimersAsync();
      await attachPromise;

      expect(dashPlayer.initialize).not.toHaveBeenCalled();
      expect(dashPlayer.attachSource).not.toHaveBeenCalled();
      expect(dashPlayer.seek).toHaveBeenCalledWith(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects when DASH readiness never reaches canplay", async () => {
    vi.useFakeTimers();

    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    primary.readyState = 0;

    const internals = engine as unknown as {
      waitForPrimaryMediaReadiness: (requireCanPlay?: boolean, timeoutMs?: number, label?: string) => Promise<void>;
    };

    try {
      const readinessPromise = internals.waitForPrimaryMediaReadiness(true, 1000, "DASH stream");
      const rejection = readinessPromise.catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(1000);
      await expect(rejection).resolves.toMatchObject({
        message: "DASH stream did not become ready before playback timeout",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("avoids explicit pause while loading a replacement source", async () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const pauseSpy = vi.spyOn(primary, "pause");

    primary.paused = false;
    await engine.load({ url: "https://example.com/next-track.mp3", type: "direct" }, 0, 1);

    expect(pauseSpy).not.toHaveBeenCalled();
    expect(primary.src).toBe("https://example.com/next-track.mp3");
  });

  it("keeps the replacement video element attached to the current host when bypassing Web Audio", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio & HTMLElement }).audio;
    const host = {
      firstChild: primary,
      replaceChild: vi.fn((nextChild: FakeAudio, currentChild: FakeAudio) => {
        host.firstChild = nextChild;
        nextChild.parentElement = host;
        currentChild.parentElement = null;
      }),
    };

    primary.className = "h-full w-full object-contain";
    primary.style.cssText = "position:absolute;inset:0;";
    (primary as unknown as HTMLVideoElement).poster = "https://example.com/poster.jpg";
    primary.parentElement = host;

    (
      engine as unknown as {
        replacePrimaryMediaElement: (kind: "audio" | "video", source: { url: string; type: "direct" }) => void;
        audio: FakeAudio & HTMLElement;
      }
    ).replacePrimaryMediaElement("audio", {
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=399",
      type: "direct",
    });

    const nextPrimary = (engine as unknown as { audio: FakeAudio & HTMLElement }).audio;

    expect(nextPrimary).not.toBe(primary);
    expect(host.firstChild).toBe(nextPrimary);
    expect(nextPrimary.parentElement).toBe(host);
    expect(host.replaceChild).toHaveBeenCalledTimes(1);
    expect(nextPrimary.className).toBe("h-full w-full object-contain");
    expect(nextPrimary.style.cssText).toBe("position:absolute;inset:0;");
    expect((nextPrimary as unknown as HTMLVideoElement).poster).toBe("https://example.com/poster.jpg");
  });

  it("restores playback after moving the active media element into a new host", () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      audio: FakeAudio;
      attachMediaElementToHost: (host: HTMLElement) => void;
      canAttachMediaElement: (mediaElement: HTMLMediaElement) => boolean;
    };
    const primary = internals.audio;
    const nextHost = {
      appendChild: vi.fn((mediaElement: FakeAudio) => {
        mediaElement.parentElement = nextHost;
        mediaElement.pause();
        return mediaElement;
      }),
    } as unknown as HTMLElement;
    const playSpy = vi.spyOn(engine, "play").mockImplementation(async () => {
      primary.paused = false;
    });

    primary.paused = false;
    vi.spyOn(internals, "canAttachMediaElement").mockReturnValue(true);

    internals.attachMediaElementToHost(nextHost);

    expect(nextHost.appendChild).toHaveBeenCalledWith(primary);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(primary.parentElement).toBe(nextHost);
    expect(primary.paused).toBe(false);
  });

  it("restores playback after returning the active media element to the global host", () => {
    const engine = new AudioEngine();
    const internals = engine as unknown as {
      audio: FakeAudio;
      globalHost: HTMLElement | null;
      returnMediaElementToGlobalHost: () => void;
      canAttachMediaElement: (mediaElement: HTMLMediaElement) => boolean;
    };
    const primary = internals.audio;
    const currentHost = { appendChild: vi.fn() };
    const globalHost = {
      appendChild: vi.fn((mediaElement: FakeAudio) => {
        mediaElement.parentElement = globalHost;
        mediaElement.pause();
        return mediaElement;
      }),
    } as unknown as HTMLElement;
    const playSpy = vi.spyOn(engine, "play").mockImplementation(async () => {
      primary.paused = false;
    });

    primary.parentElement = currentHost;
    primary.paused = false;
    internals.globalHost = globalHost;
    vi.spyOn(internals, "canAttachMediaElement").mockReturnValue(true);

    internals.returnMediaElementToGlobalHost();

    expect(globalHost.appendChild).toHaveBeenCalledWith(primary);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(primary.parentElement).toBe(globalHost);
    expect(primary.paused).toBe(false);
  });

  it("restores playback when the browser pauses after the media element is returned to the global host", async () => {
    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      const internals = engine as unknown as {
        audio: FakeAudio;
        globalHost: HTMLElement | null;
        returnMediaElementToGlobalHost: () => void;
        canAttachMediaElement: (mediaElement: HTMLMediaElement) => boolean;
      };
      const primary = internals.audio;
      const currentHost = { appendChild: vi.fn() };
      const globalHost = {
        appendChild: vi.fn((mediaElement: FakeAudio) => {
          mediaElement.parentElement = globalHost;
          window.setTimeout(() => {
            mediaElement.pause();
          }, 0);
          return mediaElement;
        }),
      } as unknown as HTMLElement;
      const playSpy = vi.spyOn(engine, "play").mockImplementation(async () => {
        primary.paused = false;
      });

      primary.parentElement = currentHost;
      primary.paused = false;
      internals.globalHost = globalHost;
      vi.spyOn(internals, "canAttachMediaElement").mockReturnValue(true);

      internals.returnMediaElementToGlobalHost();
      await vi.advanceTimersByTimeAsync(0);

      expect(globalHost.appendChild).toHaveBeenCalledWith(primary);
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(primary.parentElement).toBe(globalHost);
      expect(primary.paused).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("restarts progress updates when host transfer fires pause without a new play event", async () => {
    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      const internals = engine as unknown as {
        audio: FakeAudio;
        globalHost: HTMLElement | null;
        returnMediaElementToGlobalHost: () => void;
        canAttachMediaElement: (mediaElement: HTMLMediaElement) => boolean;
      };
      const primary = internals.audio;
      const currentHost = { appendChild: vi.fn() };
      const globalHost = {
        appendChild: vi.fn((mediaElement: FakeAudio) => {
          mediaElement.parentElement = globalHost;
          mediaElement.dispatchEvent(new Event("pause"));
          return mediaElement;
        }),
      } as unknown as HTMLElement;
      const startProgressUpdatesSpy = vi.spyOn(
        engine as unknown as { startProgressUpdates: () => void },
        "startProgressUpdates",
      );
      const playSpy = vi.spyOn(engine, "play");

      primary.parentElement = currentHost;
      primary.paused = false;
      internals.globalHost = globalHost;
      vi.spyOn(internals, "canAttachMediaElement").mockReturnValue(true);

      internals.returnMediaElementToGlobalHost();
      await vi.advanceTimersByTimeAsync(0);

      expect(globalHost.appendChild).toHaveBeenCalledWith(primary);
      expect(startProgressUpdatesSpy).toHaveBeenCalled();
      expect(playSpy).not.toHaveBeenCalled();
      expect(primary.parentElement).toBe(globalHost);
      expect(primary.paused).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps progress active when only the silent primary video pauses during split playback", () => {
    const engine = new AudioEngine();
    const onPause = vi.fn();
    const startProgressUpdatesSpy = vi.spyOn(
      engine as unknown as { startProgressUpdates: () => void },
      "startProgressUpdates",
    );
    const internals = engine as unknown as {
      audio: FakeAudio;
      companionAudio: FakeAudio | null;
    };

    engine.on("pause", onPause);

    const primary = internals.audio;
    const companion = new FakeAudio();
    companion.paused = false;
    internals.companionAudio = companion;
    primary.paused = false;

    primary.pause();

    expect(startProgressUpdatesSpy).toHaveBeenCalled();
    expect(onPause).not.toHaveBeenCalled();
    expect(engine.paused).toBe(false);
  });

  it("starts companion audio muted before unmuting split direct playback", async () => {
    const engine = new AudioEngine();

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=399",
      audioUrl: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    const internals = engine as unknown as {
      audio: FakeAudio;
      companionAudio: FakeAudio | null;
    };
    const primary = internals.audio;
    const companion = internals.companionAudio;

    expect(companion).not.toBeNull();

    const primaryPlaySpy = vi.spyOn(primary, "play");
    const companionPlaySpy = vi.spyOn(companion!, "play").mockImplementation(async function (this: FakeAudio) {
      expect(this.muted).toBe(true);
      this.paused = false;
      this.dispatchEvent(new Event("play"));
      this.dispatchEvent(new Event("playing"));
    });

    await engine.play();

    expect(primaryPlaySpy).toHaveBeenCalledTimes(1);
    expect(companionPlaySpy).toHaveBeenCalledTimes(1);
    expect(companion?.muted).toBe(false);
  });

  it("forwards companion audio errors with a readable reason", async () => {
    const engine = new AudioEngine();
    const onError = vi.fn();

    engine.on("error", onError);

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=137",
      audioUrl: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    const companion = (engine as unknown as { companionAudio: FakeAudio | null }).companionAudio;
    expect(companion).not.toBeNull();

    companion!.error = {
      code: 4,
      message: "Source not supported",
    };
    companion!.dispatchEvent(new Event("error"));

    expect(onError).toHaveBeenCalledWith("Companion audio stream failed: the media format is not supported. Source not supported (code 4)");
  });

  it("prefers the original split-playback failure over pause interruption noise", async () => {
    const engine = new AudioEngine();

    await engine.load({
      url: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=137",
      audioUrl: "https://rr3---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    const internals = engine as unknown as {
      audio: FakeAudio;
      companionAudio: FakeAudio | null;
    };

    vi.spyOn(internals.audio, "play").mockRejectedValue(
      new Error("The play() request was interrupted by a call to pause(). https://goo.gl/LdLk22"),
    );
    vi.spyOn(internals.companionAudio!, "play").mockRejectedValue(
      new Error("NotAllowedError: play() failed because the user didn't interact with the document first."),
    );

    await expect(engine.play()).rejects.toThrow(
      "NotAllowedError: play() failed because the user didn't interact with the document first.",
    );
  });

  it("keeps the configured output volume when loading a new source without an active crossfade", async () => {
    const engine = new AudioEngine();

    engine.setVolume(0.35);
    await engine.load({ url: "https://example.com/first-track.mp3", type: "direct" });
    await engine.load({ url: "https://example.com/second-track.mp3", type: "direct" });

    expect((engine as unknown as { audio: FakeAudio }).audio.volume).toBe(0.35);
  });

  it("aborts an active crossfade before loading a replacement source", async () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const crossfadeAudio = new FakeAudio();
    crossfadeAudio.paused = false;
    crossfadeAudio.src = "https://example.com/crossfade-track.mp3";
    const crossfadePauseSpy = vi.spyOn(crossfadeAudio, "pause");
    const crossfadeLoadSpy = vi.spyOn(crossfadeAudio, "load");

    const internals = engine as unknown as {
      audio: FakeAudio;
      crossfadeAudio: FakeAudio | null;
      crossfadeSource: { disconnect: ReturnType<typeof vi.fn> } | null;
      crossfadeGainNode: { disconnect: ReturnType<typeof vi.fn> } | null;
      gainNode: ReturnType<typeof createGainNode> | null;
      isCrossfading: boolean;
      crossfadeRequested: boolean;
    };

    internals.crossfadeAudio = crossfadeAudio;
    internals.crossfadeSource = { disconnect: vi.fn() };
    internals.crossfadeGainNode = { disconnect: vi.fn() };
    internals.gainNode = createGainNode();
    internals.gainNode.gain.value = 0;
    internals.isCrossfading = true;
    internals.crossfadeRequested = true;
    primary.paused = false;

    await engine.load({ url: "https://example.com/next-track.mp3", type: "direct" }, 0, 1);

    expect(crossfadePauseSpy).toHaveBeenCalledTimes(1);
    expect(crossfadeLoadSpy).toHaveBeenCalledTimes(1);
    expect(crossfadeAudio.src).toBe("");
    expect(internals.crossfadeSource).toBeNull();
    expect(internals.crossfadeGainNode).toBeNull();
    expect(internals.crossfadeAudio).toBeNull();
    expect(internals.isCrossfading).toBe(false);
    expect(internals.crossfadeRequested).toBe(false);
    expect(internals.gainNode?.gain.value).toBe(1);
  });

  it("pauses crossfade audio when playback is paused mid-handoff", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const primaryPauseSpy = vi.spyOn(primary, "pause");
    const crossfadeAudio = new FakeAudio();
    crossfadeAudio.paused = false;
    crossfadeAudio.src = "https://example.com/crossfade-track.mp3";
    const crossfadePauseSpy = vi.spyOn(crossfadeAudio, "pause");
    const crossfadeLoadSpy = vi.spyOn(crossfadeAudio, "load");

    const internals = engine as unknown as {
      crossfadeAudio: FakeAudio | null;
      crossfadeSource: { disconnect: ReturnType<typeof vi.fn> } | null;
      crossfadeGainNode: { disconnect: ReturnType<typeof vi.fn> } | null;
      gainNode: ReturnType<typeof createGainNode> | null;
      isCrossfading: boolean;
      crossfadeRequested: boolean;
    };

    internals.crossfadeAudio = crossfadeAudio;
    internals.crossfadeSource = { disconnect: vi.fn() };
    internals.crossfadeGainNode = { disconnect: vi.fn() };
    internals.gainNode = createGainNode();
    internals.gainNode.gain.value = 0;
    internals.isCrossfading = true;
    internals.crossfadeRequested = true;
    primary.paused = false;

    engine.pause();

    expect(primaryPauseSpy).toHaveBeenCalledTimes(1);
    expect(crossfadePauseSpy).toHaveBeenCalledTimes(1);
    expect(crossfadeLoadSpy).toHaveBeenCalledTimes(1);
    expect(crossfadeAudio.src).toBe("");
    expect(internals.crossfadeAudio).toBeNull();
    expect(internals.crossfadeSource).toBeNull();
    expect(internals.crossfadeGainNode).toBeNull();
    expect(internals.isCrossfading).toBe(false);
    expect(internals.crossfadeRequested).toBe(false);
    expect(internals.gainNode?.gain.value).toBe(1);
  });

  it("avoids explicit pause calls when internally swapping YouTube video sources", async () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;

    await engine.load({
      url: "https://rr1---sn-example.googlevideo.com/videoplayback?id=test&itag=137",
      audioUrl: "https://rr1---sn-example.googlevideo.com/videoplayback?id=test&itag=140",
      type: "direct",
    });

    const companion = (engine as unknown as { companionAudio: FakeAudio | null }).companionAudio;
    expect(companion).not.toBeNull();

    const primaryPauseSpy = vi.spyOn(primary, "pause");
    const companionPauseSpy = vi.spyOn(companion!, "pause");

    await engine.load({
      url: "https://rr1---sn-example.googlevideo.com/videoplayback?id=test&itag=18",
      type: "direct",
    });

    expect(primaryPauseSpy).not.toHaveBeenCalled();
    expect(companionPauseSpy).not.toHaveBeenCalled();
  });

  it("re-emits loadstart when playback falls back into buffering", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const onLoadStart = vi.fn();

    engine.on("loadstart", onLoadStart);

    primary.dispatchEvent(new Event("waiting"));
    primary.dispatchEvent(new Event("stalled"));

    expect(onLoadStart).toHaveBeenCalledTimes(2);
  });

  it("emits interruption reasons for waiting and stalled playback", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    const onInterrupted = vi.fn();

    engine.on("interrupted", onInterrupted);

    primary.dispatchEvent(new Event("waiting"));
    primary.dispatchEvent(new Event("stalled"));

    expect(onInterrupted).toHaveBeenNthCalledWith(1, "waiting");
    expect(onInterrupted).toHaveBeenNthCalledWith(2, "stalled");
  });

  it("rethrows play failures so callers can recover", async () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;

    vi.spyOn(primary, "play").mockRejectedValue(new Error("Playback blocked"));

    await expect(engine.play()).rejects.toThrow("Playback blocked");
  });

  it("retries Apple-touch direct audio playback once when the first start is interrupted", async () => {
    const originalUserAgent = navigator.userAgent;
    const originalPlatform = navigator.platform;
    const originalMaxTouchPoints = navigator.maxTouchPoints;

    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPad; CPU OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
    });
    Object.defineProperty(navigator, "platform", {
      configurable: true,
      value: "iPad",
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 5,
    });

    vi.useFakeTimers();

    try {
      const engine = new AudioEngine();
      await engine.load({
        url: "https://example.com/audio/song.m4a",
        type: "direct",
        mediaElementKind: "audio",
      });

      const primary = (engine as unknown as { audio: FakeAudio }).audio;
      const playSpy = vi.spyOn(primary, "play");
      playSpy
        .mockRejectedValueOnce(new Error("AbortError: The play() request was interrupted"))
        .mockImplementationOnce(async function retry(this: FakeAudio) {
          this.paused = false;
          this.dispatchEvent(new Event("play"));
          this.dispatchEvent(new Event("playing"));
        });

      const playPromise = engine.play();
      await vi.advanceTimersByTimeAsync(120);
      await playPromise;

      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(primary.paused).toBe(false);
    } finally {
      vi.useRealTimers();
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
    }
  });

  it("delegates currentTime, duration, paused, and isLoading to the crossfade audio element when crossfading", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    primary.currentTime = 90;
    primary.duration = 180;
    primary.paused = false;
    primary.readyState = 4;

    const crossfadeAudio = new FakeAudio();
    crossfadeAudio.currentTime = 5;
    crossfadeAudio.duration = 240;
    crossfadeAudio.paused = true;
    crossfadeAudio.readyState = 1; // loading

    const internals = engine as unknown as {
      isCrossfading: boolean;
      crossfadeAudio: FakeAudio | null;
    };

    internals.isCrossfading = true;
    internals.crossfadeAudio = crossfadeAudio;

    expect(engine.currentTime).toBe(5);
    expect(engine.duration).toBe(240);
    expect(engine.paused).toBe(true);
    expect(engine.isLoading).toBe(true);
  });

  it("targets the crossfade audio element when seeking during a crossfade", () => {
    const engine = new AudioEngine();
    const primary = (engine as unknown as { audio: FakeAudio }).audio;
    primary.currentTime = 90;

    const crossfadeAudio = new FakeAudio();
    crossfadeAudio.currentTime = 5;

    const internals = engine as unknown as {
      isCrossfading: boolean;
      crossfadeAudio: FakeAudio | null;
    };

    internals.isCrossfading = true;
    internals.crossfadeAudio = crossfadeAudio;

    engine.seek(30);

    expect(crossfadeAudio.currentTime).toBe(30);
    expect(primary.currentTime).toBe(90);
  });
});
