import { usePlayer, usePlayerTimeline } from "@/contexts/PlayerContext";
import { formatDuration } from "@/lib/utils/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X, Music, ListMusic, Mic2, GripVertical } from "@/lib/icons/lucide-wrapper";
import { Button } from "@/components/ui/button";
import { ArtistLink } from "@/components/artist/ArtistLink";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { TrackOptionsMenu } from "@/components/context-menu/TrackOptionsMenu";
import { motion } from "framer-motion";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSettings } from "@/contexts/SettingsContext";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { triggerRightPanelHaptic } from "@/lib/ui/haptics";
import { getMotionProfile } from "@/lib/ui/motion";
import {
  getVideoFrameAspectRatio,
  getVideoFramePreference,
  VIDEO_PLAYBACK_PREFERENCES_CHANGED_EVENT,
  type VideoFramePreference,
} from "@/lib/audio/videoPlaybackPreferences";
import { getAudioEngine } from "@/lib/audio/audioEngine";
import { getYoutubeEmbedManager } from "@/lib/audio/youtubeEmbedManager";
import { getTrackArtworkUrl } from "@/lib/track/trackArtwork";
import { useTouchCapableDevice } from "@/lib/utils/performanceProfile";
import type { Track } from "@/types/music";
import { preloadFullScreenPlayerModule } from "@/components/fullscreen-player/preload";

const LyricsPanel = lazy(async () => {
  const module = await import("@/components/shell/LyricsPanel");
  return { default: module.LyricsPanel };
});

function isArtistId(value: unknown): value is number | string {
  return typeof value === "number" || typeof value === "string";
}

function hasYoutubeEmbedSource(track: Pick<Track, "source" | "sourceId"> | null | undefined) {
  return track?.source === "youtube-music" && typeof track.sourceId === "string" && track.sourceId.trim().length > 0;
}

function RightPanelArtwork({
  isPlaying,
  playbackMode,
  preferLightweightPlaybackUi,
  track,
}: {
  isPlaying: boolean;
  playbackMode: "native" | "youtube-embed";
  preferLightweightPlaybackUi: boolean;
  track: Track;
}) {
  const { isFullScreen } = usePlayer();
  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const [videoFramePreference, setVideoFramePreferenceState] = useState<VideoFramePreference>(() => getVideoFramePreference());
  const [videoElementAspectRatio, setVideoElementAspectRatio] = useState<number | null>(null);
  const [hasRenderedVideoFrame, setHasRenderedVideoFrame] = useState(false);
  const [hasMountedYoutubeEmbedFrame, setHasMountedYoutubeEmbedFrame] = useState(false);
  const aspectRatio = useMemo(() => videoElementAspectRatio || getVideoFrameAspectRatio(videoFramePreference), [videoElementAspectRatio, videoFramePreference]);
  const artworkUrl = getTrackArtworkUrl(track);
  const showsYoutubeEmbedSurface =
    track.isVideo === true
    && playbackMode === "youtube-embed"
    && hasYoutubeEmbedSource(track);
  const showsVideoSurface = track.isVideo === true || showsYoutubeEmbedSurface;

  useEffect(() => {
    const syncPreferences = () => {
      setVideoFramePreferenceState(getVideoFramePreference());
    };

    syncPreferences();
    window.addEventListener(VIDEO_PLAYBACK_PREFERENCES_CHANGED_EVENT, syncPreferences);
    window.addEventListener("storage", syncPreferences);

    return () => {
      window.removeEventListener(VIDEO_PLAYBACK_PREFERENCES_CHANGED_EVENT, syncPreferences);
      window.removeEventListener("storage", syncPreferences);
    };
  }, []);

  useEffect(() => {
    const host = videoHostRef.current;
    if (!host || !showsVideoSurface || isFullScreen) return;

    if (showsYoutubeEmbedSurface) {
      const embedManager = getYoutubeEmbedManager();
      embedManager.attachHost(host);

      return () => {
        if (embedManager.isAttachedToHost(host)) {
          embedManager.returnToGlobalHost();
        }
      };
    }

    const audioEngine = getAudioEngine();
    const mediaElement = audioEngine.getMediaElement();
    if (!(mediaElement instanceof HTMLVideoElement)) {
      return;
    }

    const syncAspectRatio = () => {
      const ratio = mediaElement.videoWidth > 0 && mediaElement.videoHeight > 0
        ? mediaElement.videoWidth / mediaElement.videoHeight
        : null;
      setVideoElementAspectRatio(ratio);
    };

    const maybeMarkVideoFrameReady = () => {
      if (mediaElement.videoWidth <= 0 || mediaElement.videoHeight <= 0 || mediaElement.readyState < 2) {
        return;
      }

      setHasRenderedVideoFrame(true);
    };

    let videoFrameCallbackId: number | null = null;
    const requestPaintedFrame = () => {
      if (typeof mediaElement.requestVideoFrameCallback !== "function") {
        maybeMarkVideoFrameReady();
        return;
      }

      if (videoFrameCallbackId !== null) {
        return;
      }

      videoFrameCallbackId = mediaElement.requestVideoFrameCallback(() => {
        videoFrameCallbackId = null;
        maybeMarkVideoFrameReady();
      });
    };

    mediaElement.className = "pointer-events-none h-full w-full bg-black object-contain";
    mediaElement.playsInline = true;
    mediaElement.controls = false;
    mediaElement.preload = "auto";
    mediaElement.poster = artworkUrl || "";
    mediaElement.removeAttribute("muted");
    mediaElement.muted = false;

    audioEngine.attachMediaElementToHost(host);

    mediaElement.addEventListener("loadedmetadata", syncAspectRatio);
    mediaElement.addEventListener("loadeddata", requestPaintedFrame);
    mediaElement.addEventListener("canplay", syncAspectRatio);
    mediaElement.addEventListener("canplay", requestPaintedFrame);
    mediaElement.addEventListener("playing", syncAspectRatio);
    mediaElement.addEventListener("playing", requestPaintedFrame);
    mediaElement.addEventListener("timeupdate", requestPaintedFrame);
    mediaElement.addEventListener("seeked", requestPaintedFrame);

    syncAspectRatio();
    requestPaintedFrame();

    return () => {
      mediaElement.removeEventListener("loadedmetadata", syncAspectRatio);
      mediaElement.removeEventListener("loadeddata", requestPaintedFrame);
      mediaElement.removeEventListener("canplay", syncAspectRatio);
      mediaElement.removeEventListener("canplay", requestPaintedFrame);
      mediaElement.removeEventListener("playing", syncAspectRatio);
      mediaElement.removeEventListener("playing", requestPaintedFrame);
      mediaElement.removeEventListener("timeupdate", requestPaintedFrame);
      mediaElement.removeEventListener("seeked", requestPaintedFrame);
      if (videoFrameCallbackId !== null && typeof mediaElement.cancelVideoFrameCallback === "function") {
        mediaElement.cancelVideoFrameCallback(videoFrameCallbackId);
      }
      if (audioEngine.isMediaElementAttachedToHost(host)) {
        audioEngine.returnMediaElementToGlobalHost();
      }
    };
  }, [artworkUrl, isFullScreen, showsVideoSurface, showsYoutubeEmbedSurface, track.id]);

  useEffect(() => {
    if (!showsVideoSurface || showsYoutubeEmbedSurface) {
      setVideoElementAspectRatio(null);
    }
  }, [showsVideoSurface, showsYoutubeEmbedSurface]);

  useEffect(() => {
    setHasRenderedVideoFrame(false);
  }, [playbackMode, track.id, track.isVideo, track.source, track.sourceId]);

  useEffect(() => {
    const host = videoHostRef.current;
    if (!host || !showsYoutubeEmbedSurface) {
      setHasMountedYoutubeEmbedFrame(false);
      return;
    }

    const syncMountedFrameState = () => {
      setHasMountedYoutubeEmbedFrame(Boolean(host.querySelector("iframe")));
    };

    syncMountedFrameState();

    const observer = new MutationObserver(syncMountedFrameState);
    observer.observe(host, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
    };
  }, [showsYoutubeEmbedSurface, track.id, track.source, track.sourceId]);

  return (
    <div
      className={`right-panel-artwork relative overflow-hidden shadow-2xl group ${showsVideoSurface ? "w-full bg-black/55" : "aspect-square"}`}
      style={showsVideoSurface ? { aspectRatio } : undefined}
    >
      {showsVideoSurface ? (
        <div className="relative h-full w-full bg-black">
          {artworkUrl ? (
            <img
              src={artworkUrl}
              alt=""
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                showsYoutubeEmbedSurface
                  ? hasMountedYoutubeEmbedFrame ? "opacity-0" : "opacity-100"
                  : !hasRenderedVideoFrame ? "opacity-100" : "opacity-0"
              }`}
            />
          ) : null}
          <div ref={videoHostRef} className="pointer-events-none relative h-full w-full bg-black" />
        </div>
      ) : (
        <img
          src={artworkUrl}
          alt={track.title}
          className={`h-full w-full object-cover ${preferLightweightPlaybackUi ? "" : "transition-transform"} ${isPlaying && !preferLightweightPlaybackUi ? "scale-105" : "scale-100"}`}
          style={preferLightweightPlaybackUi ? undefined : { transitionDuration: "3000ms" }}
        />
      )}

      <div
        className="absolute inset-0 pointer-events-none opacity-10"
        style={{
          backgroundColor: "hsl(0 0% 0% / 0.06)",
        }}
      />
    </div>
  );
}

interface RightPanelProps {
  presentation?: "docked" | "overlay";
}

export function RightPanel({ presentation = "docked" }: RightPanelProps) {
  const { currentTrack, playbackMode, toggleRightPanel, rightPanelTab, setRightPanelTab, isPlaying, queue, play, reorderQueue, seek, toggleFullScreen } = usePlayer();
  const { currentTime } = usePlayerTimeline();
  const { rightPanelStyle, lyricsSyncMode } = useSettings();
  const {
    allowHeavyBlur,
    allowShellAmbientMotion,
    motionEnabled,
    preferLightweightMotion,
    touchPlaybackBatterySaverActive,
    websiteMode,
  } = useMotionPreferences();
  const isTouchCapableDevice = useTouchCapableDevice();
  const motionProfile = getMotionProfile(websiteMode);
  const panelMotionEnabled = motionEnabled && !preferLightweightMotion;
  const tab = rightPanelTab;
  const warmFullScreenPlayer = useMemo(
    () => () => {
      void preloadFullScreenPlayerModule().catch(() => undefined);
    },
    [],
  );
  const getPanelSectionMotion = (delay: number) => ({
    initial: panelMotionEnabled ? { opacity: 0, y: 16, scale: 0.988 } : false,
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: panelMotionEnabled
      ? {
          type: "spring" as const,
          stiffness: 320,
          damping: 30,
          mass: 0.82,
          delay,
        }
      : { duration: 0 },
  });

  useEffect(() => {
    if (!currentTrack) return;

    let cancelled = false;

    void Promise.all([
      import("@/components/shell/LyricsPanel"),
      import("@/lib/utils/lyricsPanelData"),
    ])
      .then(([, module]) => {
        if (cancelled) return;
        module.preloadLyricsForTrack(currentTrack);
      })
      .catch(() => {
        // Ignore preload failures and let the visible panel retry on demand.
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  useEffect(() => {
    if (!currentTrack) return;
    warmFullScreenPlayer();
  }, [currentTrack, warmFullScreenPlayer]);

  if (!currentTrack) return null;

  const currentIdx = queue.findIndex((t) => t.id === currentTrack.id);
  const upNext = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;
  const artworkUrl = getTrackArtworkUrl(currentTrack);
  const showArtworkShell = rightPanelStyle === "artwork";
  const showTouchQuickActions = isTouchCapableDevice && presentation === "overlay";

  return (
    <div className={`right-panel-shell h-full flex flex-col overflow-hidden chrome-bar relative isolate ${rightPanelStyle === "artwork" ? "right-panel-shell-artwork" : "right-panel-shell-classic"}`}>
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {showArtworkShell && allowHeavyBlur && artworkUrl ? (
          <div className="absolute inset-0">
            <div className="shell-artwork-wash right-panel-shell-artwork-wash">
              <img
                src={artworkUrl}
                alt=""
                loading="eager"
                decoding="async"
              />
            </div>
          </div>
        ) : null}
        <div
          className="absolute inset-0"
          style={{
            background: showArtworkShell
              ? `radial-gradient(circle at 16% 16%, hsl(var(--dynamic-accent) / 0.26), transparent 34%),
radial-gradient(circle at 86% 92%, hsl(var(--dynamic-accent) / 0.14), transparent 42%),
linear-gradient(180deg, hsl(0 0% 100% / 0.04), transparent 24%, hsl(0 0% 0% / 0.42) 56%, hsl(0 0% 0% / 0.9) 100%)`
              : "linear-gradient(180deg, hsl(0 0% 0%), hsl(0 0% 0%))",
            opacity: showArtworkShell ? (allowShellAmbientMotion ? 0.92 : 0.88) : 1,
          }}
        />
      </div>

      <motion.div
        className="right-panel-content-zone relative z-10"
        initial={panelMotionEnabled ? { opacity: 0, x: 24, scale: 0.984 } : false}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={panelMotionEnabled
          ? {
              type: "spring",
              stiffness: 260,
              damping: 28,
              mass: 0.94,
            }
          : { duration: 0 }}
      >
        {/* Header */}
        <motion.div
          {...getPanelSectionMotion(0.02)}
          className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2 xl:px-6 xl:pt-5"
        >
          <div className="flex items-center gap-2">
            <Music className="right-panel-compact-icon h-5 w-5 text-muted-foreground" absoluteStrokeWidth />
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Now Playing</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close now playing panel"
            className="group right-panel-control icon-swipe-hover rotate-on-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent"
            onClick={() => {
              triggerRightPanelHaptic("close");
              toggleRightPanel();
            }}
          >
            <X className="h-5 w-5 transition-transform duration-300 group-hover:rotate-90" absoluteStrokeWidth />
          </Button>
        </motion.div>

        {showTouchQuickActions ? (
          <motion.div
            {...getPanelSectionMotion(0.04)}
            className="relative z-10 px-4 pb-3 xl:px-6"
          >
            <div className="grid grid-cols-2 gap-2 rounded-[22px] border border-white/10 bg-white/[0.03] p-1.5">
              <Button
                variant="ghost"
                type="button"
                aria-label="Show lyrics panel"
                className={`h-11 rounded-[18px] text-sm font-semibold transition-colors ${tab === "lyrics" ? "bg-white text-black hover:bg-white/90 hover:text-black" : "text-white/74 hover:bg-white/10 hover:text-white"}`}
                onClick={() => setRightPanelTab("lyrics")}
              >
                <Mic2 className="mr-2 h-4 w-4" absoluteStrokeWidth />
                Lyrics
              </Button>
              <Button
                variant="ghost"
                type="button"
                aria-label="Show queue panel"
                className={`h-11 rounded-[18px] text-sm font-semibold transition-colors ${tab === "queue" ? "bg-white text-black hover:bg-white/90 hover:text-black" : "text-white/74 hover:bg-white/10 hover:text-white"}`}
                onClick={() => setRightPanelTab("queue")}
              >
                <ListMusic className="mr-2 h-4 w-4" absoluteStrokeWidth />
                Queue
              </Button>
            </div>
          </motion.div>
        ) : null}

        {/* Artwork & Track Info */}
        <motion.div
          {...getPanelSectionMotion(0.06)}
          className="relative z-10 px-4 pb-4 xl:px-6"
        >
          <TrackContextMenu track={currentTrack} tracks={queue}>
            <motion.button
              type="button"
              key={currentTrack.id}
              layoutId="right-panel-artwork"
              initial={panelMotionEnabled ? { scale: 0.88, opacity: 0, y: 18 } : false}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={panelMotionEnabled
                ? {
                    type: "spring",
                    stiffness: 240,
                    damping: 22,
                    mass: 0.86,
                    delay: 0.08,
                  }
                : { duration: 0 }}
              className="group cursor-pointer"
              aria-label={`Open full screen player for ${currentTrack.title}`}
              onClick={() => {
                warmFullScreenPlayer();
                toggleFullScreen();
              }}
              onMouseEnter={warmFullScreenPlayer}
              onFocus={warmFullScreenPlayer}
              onPointerDown={warmFullScreenPlayer}
            >
              <RightPanelArtwork
                isPlaying={isPlaying}
                playbackMode={playbackMode}
                preferLightweightPlaybackUi={touchPlaybackBatterySaverActive}
                track={currentTrack}
              />
            </motion.button>
          </TrackContextMenu>
        </motion.div>

        <motion.div
          {...getPanelSectionMotion(0.1)}
          className="relative z-10 flex items-end gap-3 px-4 pb-3 xl:px-6"
        >
          <div className="flex-1 min-w-0">
            <motion.h3
              key={`t-${currentTrack.id}`}
              initial={panelMotionEnabled ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={panelMotionEnabled ? motionProfile.spring.control : { duration: 0 }}
              className="text-base font-bold text-foreground truncate"
            >
              {currentTrack.title}
            </motion.h3>
            <motion.p
              key={`a-${currentTrack.id}`}
              initial={panelMotionEnabled ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={panelMotionEnabled
                ? {
                    ...motionProfile.spring.control,
                    delay: 0.03,
                  }
                : { duration: 0 }}
              className="text-sm text-muted-foreground"
            >
              {currentTrack.artists && currentTrack.artists.length > 0 ? (
                currentTrack.artists.map((a, i) => (
                  <span key={a.id}>
                     <ArtistLink
                      name={a.name}
                      artistId={isArtistId(a.id) ? a.id : undefined}
                      className="inline text-sm text-muted-foreground"
                    />
                    {i < currentTrack.artists!.length - 1 && <span className="text-muted-foreground">, </span>}
                  </span>
                ))
              ) : (
                <ArtistLink
                  name={currentTrack.artist}
                  artistId={currentTrack.artistId}
                  className="inline text-sm text-muted-foreground"
                />
              )}
            </motion.p>
          </div>
          <TrackOptionsMenu
            track={currentTrack}
            tracks={queue}
            buttonClassName="right-panel-menu-button icon-swipe-hover relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full p-0 shadow-none backdrop-blur-0 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </motion.div>
      </motion.div>

      {/* Tab Content */}
      {tab === "lyrics" ? (
        <motion.div
          key={`lyrics-${currentTrack.id}`}
          {...getPanelSectionMotion(0.14)}
          className="relative z-10 flex-1 overflow-hidden px-3 pb-5 xl:px-4 xl:pb-6"
        >
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Loading lyrics...
              </div>
            }
          >
            <LyricsPanel
              currentTime={lyricsSyncMode === "follow" ? currentTime : 0}
              onSeek={seek}
              track={currentTrack}
              compact
            />
          </Suspense>
        </motion.div>
      ) : (
        <motion.div
          key={`queue-${currentTrack.id}`}
          {...getPanelSectionMotion(0.14)}
          className="relative z-10 flex-1 overflow-hidden"
        >
        <ScrollArea className="relative z-10 flex-1 px-4 pb-5 xl:px-5 xl:pb-6">
          {/* Now Playing */}
          <div className="px-2 pt-3 pb-1">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Now Playing</span>
          </div>
          <motion.div
            initial={panelMotionEnabled ? { opacity: 0, y: 14, scale: 0.992 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={panelMotionEnabled
              ? {
                  type: "spring",
                  stiffness: 320,
                  damping: 30,
                  mass: 0.84,
                  delay: 0.18,
                }
              : { duration: 0 }}
            className="right-panel-row right-panel-row-current right-panel-row-readable group relative isolate flex min-h-[78px] w-full items-center gap-2.5 overflow-hidden rounded-[26px] px-2.5 py-3"
          >
            <img 
              src={getTrackArtworkUrl(currentTrack)} 
              alt="" 
              className="force-round-artwork h-11 w-11 shrink-0 object-cover" 
              loading="eager"
              decoding="async"
            />
            <div className="min-w-0 flex-1">
              <p className="right-panel-row-title truncate text-[0.98rem] font-semibold leading-tight text-foreground">{currentTrack.title}</p>
              <p className="right-panel-row-subtitle mt-1 truncate text-sm leading-tight text-muted-foreground">
                <ArtistLink
                  name={currentTrack.artist}
                  artistId={currentTrack.artistId}
                  className="inline-block max-w-full truncate align-top text-sm text-muted-foreground"
                />
              </p>
            </div>
            <span className="right-panel-row-meta shrink-0 pl-1.5 font-mono text-[0.82rem] text-muted-foreground">{formatDuration(currentTrack.duration)}</span>
          </motion.div>

          {/* Up Next */}
          {upNext.length > 0 && (
            <>
              <div className="px-2 pt-4 pb-1">
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Next Up</span>
              </div>
              {upNext.map((track, i) => {
                const queueIdx = currentIdx + 1 + i;
                return (
                  <motion.div
                    key={`${track.id}-${i}`}
                    initial={panelMotionEnabled ? { opacity: 0, y: 16, scale: 0.992 } : false}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={panelMotionEnabled
                      ? {
                          type: "spring",
                          stiffness: 320,
                          damping: 30,
                          mass: 0.84,
                          delay: 0.22 + (Math.min(i, 7) * 0.028),
                        }
                      : { duration: 0 }}
                    className="right-panel-row right-panel-row-readable group relative isolate flex min-h-[78px] w-full items-center gap-2.5 overflow-hidden rounded-[26px] px-2.5 py-3 text-left"
                    draggable={!isTouchCapableDevice}
                    onDragStart={(e) => e.dataTransfer.setData("queue-idx", String(queueIdx))}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = parseInt(e.dataTransfer.getData("queue-idx"));
                      if (!isNaN(from) && from !== queueIdx) reorderQueue(from, queueIdx);
                    }}
                  >
                    {isTouchCapableDevice ? null : (
                      <GripVertical className="right-panel-row-grip h-[18px] w-[18px] shrink-0 cursor-grab text-muted-foreground opacity-0 transition-[opacity,color] group-hover:opacity-70" />
                    )}
                    <img
                      src={getTrackArtworkUrl(track)}
                      alt=""
                      className="force-round-artwork h-11 w-11 shrink-0 cursor-pointer object-cover"
                      onClick={() => play(track, queue)}
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="min-w-0 flex-1 cursor-pointer" onClick={() => play(track, queue)}>
                      <p className="right-panel-row-title truncate text-[0.98rem] font-semibold leading-tight text-foreground transition-colors">{track.title}</p>
                      <p className="right-panel-row-subtitle mt-1 truncate text-sm leading-tight text-muted-foreground transition-colors">
                        <ArtistLink
                          name={track.artist}
                          artistId={track.artistId}
                          className="inline-block max-w-full truncate align-top text-sm text-muted-foreground transition-colors"
                        />
                      </p>
                    </div>
                    <span className="right-panel-row-meta shrink-0 pl-1.5 font-mono text-[0.82rem] text-muted-foreground transition-colors">
                      {formatDuration(track.duration)}
                    </span>
                  </motion.div>
                );
              })}
            </>
          )}
          {upNext.length === 0 && (
            <div className="text-center py-8">
              <ListMusic className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">Queue is empty</p>
            </div>
          )}
        </ScrollArea>
        </motion.div>
      )}
    </div>
  );
}
