import {
  Heart,
  ListMusic,
  Mic2,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "@/lib/icons/lucide-wrapper";
import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useRef } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

import { QualityPicker } from "@/components/player/QualityPicker";
import { ArtistsLink } from "@/components/artist/ArtistsLink";

import { PlayerSeekRow } from "@/components/player/PlayerSeekRow";
import { PrimaryTransportGlyph } from "@/components/player/PrimaryTransportIcons";
import {
  bottomPlayerActiveTransportControlClassName,
  bottomPlayerPauseIconClassName,
  bottomPlayerPlayIconClassName,
  bottomPlayerPrimaryTransportControlClassName,
  bottomPlayerSkipIconClassName,
  bottomPlayerTransportControlClassName,
  bottomPlayerTransportIconClassName,
} from "@/components/player/transportControlStyles";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { Button } from "@/components/ui/button";
import { VolumeBar } from "@/components/player/VolumeBar";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { usePlayer, usePlayerTimeline } from "@/contexts/PlayerContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { formatAudioQualityLabel, getPlayableAudioQualityForTrack } from "@/lib/audio/audioQuality";
import { getTrackSource } from "@/lib/utils/librarySources";
import { triggerRightPanelHaptic } from "@/lib/ui/haptics";
import {
  getControlHover,
  getControlTap,
  getMotionProfile,
} from "@/lib/ui/motion";
import { useTouchCapableDevice } from "@/lib/utils/performanceProfile";
import { getTrackArtworkUrl } from "@/lib/track/trackArtwork";
import { preloadFullScreenPlayerModule } from "@/components/fullscreen-player/preload";

const MotionButton = motion(Button);
const LazyPlayerSettings = lazy(async () => {
  const module = await import("@/components/settings/PlayerSettings");
  return { default: module.PlayerSettings };
});

function UtilityControlFallback() {
  return <div className="h-9 w-9 shrink-0 bg-transparent" aria-hidden="true" />;
}

export type BottomPlayerShellWidthMode = "full" | "half" | "quarter";
type BottomPlayerTouchLayout = "default" | "tablet-landscape";

type BottomPlayerProps = {
  shellWidthMode?: BottomPlayerShellWidthMode;
  touchLayout?: BottomPlayerTouchLayout;
  touchTabletViewport?: boolean;
};

type SwipeSession = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  gesture: "pending" | "fullscreen" | "track-skip";
  trackSwipeEnabled: boolean;
};

const FULLSCREEN_SWIPE_LOCK_PX = 18;
const FULLSCREEN_SWIPE_COMMIT_PX = 72;
const TRACK_SWIPE_COMMIT_PX = 72;
const FULLSCREEN_SWIPE_IGNORE_SELECTOR =
  "button, a, input, textarea, select, summary, [role='button'], [role='slider'], [data-radix-scroll-area-viewport], [data-prevent-fullscreen-swipe='true']";
const TRACK_SWIPE_REGION_SELECTOR = "[data-track-swipe-region='true']";

export function BottomPlayer(_props: BottomPlayerProps = {}) {
  const {
    shellWidthMode = "full",
    touchLayout = "default",
    touchTabletViewport = false,
  } = _props;
  const {
    currentTrack,
    quality,
    resolvedAudioQuality,
    isLoading,
    isPlaying,
    playbackSpeed,
    shuffle,
    repeat,
    volume,
    togglePlay,
    next,
    previous,
    toggleShuffle,
    toggleRepeat,
    setVolume,
    seek,
    openRightPanel,
    toggleFullScreen,
    isFullScreen,
  } = usePlayer();
  const { isLiked, toggleLike } = useLikedSongs();
  const { currentTime, duration: timelineDuration, pendingSeekTime } = usePlayerTimeline();
  const {
    bottomPlayerStyle,
    playerButtonsLayout,
    titleLineMode,
    explicitBadgeVisibility,
    qualityBadgeVisibility,
    seekbarStyle,
  } = useSettings();
  const {
    motionEnabled,
    allowHeavyBlur,
    allowShellAmbientMotion,
    preferLightweightMotion,
    touchPlaybackBatterySaverActive,
    websiteMode,
  } = useMotionPreferences();
  const isTouchCapableDevice = useTouchCapableDevice();
  const swipeSessionRef = useRef<SwipeSession | null>(null);
  const motionProfile = getMotionProfile(websiteMode);
  const playerMotionEnabled = motionEnabled && !preferLightweightMotion;
  const isBlackBottomPlayer = bottomPlayerStyle === "black";
  const useMobilePhoneLayout =
    isTouchCapableDevice
    && !touchTabletViewport
    && touchLayout !== "tablet-landscape"
    && shellWidthMode === "full";
  const compactShell = touchLayout === "tablet-landscape"
    ? false
    : shellWidthMode === "quarter" || shellWidthMode === "half";
  const utilityControlClassName =
    "player-chrome-utility icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full text-white/68 hover:shadow-[0_8px_20px_rgba(0,0,0,0.24)]";
  const likeControlClassName = titleLineMode === "double"
    ? "player-chrome-utility icon-swipe-hover relative h-10 w-10 overflow-hidden rounded-full text-white/68 hover:shadow-[0_8px_20px_rgba(0,0,0,0.24)]"
    : utilityControlClassName;
  const likeIconClassName = titleLineMode === "double" ? "h-[22px] w-[22px]" : "h-5 w-5";
  const trackDuration = currentTrack?.duration ?? 0;
  const resolvedDuration = timelineDuration || trackDuration;
  const seekTimeLabelsPlacement = "inline";

  const clearSwipeSession = useCallback(() => {
    swipeSessionRef.current = null;
  }, []);
  const warmFullScreenPlayer = useCallback(() => {
    void preloadFullScreenPlayerModule().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const clearGesture = () => {
      clearSwipeSession();
    };

    window.addEventListener("blur", clearGesture);
    window.addEventListener("pointercancel", clearGesture, true);

    return () => {
      window.removeEventListener("blur", clearGesture);
      window.removeEventListener("pointercancel", clearGesture, true);
    };
  }, [clearSwipeSession]);

  const handleRightPanelToggle = (tab: "queue" | "lyrics") => {
    triggerRightPanelHaptic("open");
    openRightPanel(tab);
  };

  const artworkUrl = getTrackArtworkUrl(currentTrack);
  const resolvedCurrentTime = pendingSeekTime ?? currentTime;
  const playerProgressPercent = `${Math.min(Math.max((resolvedCurrentTime / Math.max(resolvedDuration, 1)) * 100, 0), 100)}%`;
  const displayedAudioQuality = resolvedAudioQuality || getPlayableAudioQualityForTrack(
    quality,
    getTrackSource(currentTrack),
    currentTrack.audioQuality || null,
    currentTrack.isVideo === true,
  );
  const playerControlHover = getControlHover(motionEnabled, websiteMode);
  const playerControlTap = getControlTap(motionEnabled, websiteMode);
  const playerControlTransition = motionEnabled
    ? { duration: motionProfile.duration.instant, ease: motionProfile.ease.swift }
    : { duration: 0 };
  const playerGridClassName = "bottom-player-grid grid items-center gap-4 px-4 pt-2 min-[1380px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]";
  const nowPlayingClassName = "bottom-player-now-playing flex min-w-0 max-w-full items-center gap-2.5 justify-self-start min-[1380px]:max-w-[430px]";
  const transportClassName = "bottom-player-transport flex items-center justify-center gap-[18px] justify-self-center";
  const utilityClassName = "bottom-player-utility flex min-w-0 items-center justify-between gap-4 min-[1380px]:w-[248px] min-[1380px]:justify-self-end min-[1380px]:justify-end min-[1500px]:w-[280px]";
  const primaryTransportBusy = isLoading && Boolean(currentTrack);

  if (!currentTrack) return null;

  const transportControls = (
    <div className={transportClassName}>
      {!compactShell ? (
        <motion.button
          type="button"
          data-allow-global-shortcuts="true"
          aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"}
          className={`${bottomPlayerTransportControlClassName} inline-flex items-center justify-center ${shuffle ? bottomPlayerActiveTransportControlClassName : ""}`}
          onClick={toggleShuffle}
          whileHover={playerControlHover}
          whileTap={playerControlTap}
          transition={playerControlTransition}
        >
          <Shuffle className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
        </motion.button>
      ) : null}
      <motion.button
        type="button"
        data-allow-global-shortcuts="true"
        aria-label="Previous track"
        className={`${bottomPlayerTransportControlClassName} inline-flex items-center justify-center`}
        onClick={previous}
        whileHover={playerControlHover}
        whileTap={playerControlTap}
        transition={playerControlTransition}
      >
        <SkipBack className={bottomPlayerSkipIconClassName} absoluteStrokeWidth />
      </motion.button>
      <motion.button
        type="button"
        data-allow-global-shortcuts="true"
        aria-label={isPlaying ? "Pause playback" : "Resume playback"}
        aria-busy={primaryTransportBusy || undefined}
        className={`${bottomPlayerPrimaryTransportControlClassName} inline-flex items-center justify-center`}
        onClick={togglePlay}
        whileHover={playerControlHover}
        whileTap={playerControlTap}
        transition={playerControlTransition}
      >
        <PrimaryTransportGlyph
          busyClassName="h-9 w-9"
          isBusy={primaryTransportBusy}
          isPlaying={isPlaying}
          pauseClassName={bottomPlayerPauseIconClassName}
          playClassName={bottomPlayerPlayIconClassName}
        />
      </motion.button>
      <motion.button
        type="button"
        data-allow-global-shortcuts="true"
        aria-label="Next track"
        className={`${bottomPlayerTransportControlClassName} inline-flex items-center justify-center`}
        onClick={next}
        whileHover={playerControlHover}
        whileTap={playerControlTap}
        transition={playerControlTransition}
      >
        <SkipForward className={bottomPlayerSkipIconClassName} absoluteStrokeWidth />
      </motion.button>
      {!compactShell ? (
        <motion.button
          type="button"
          data-allow-global-shortcuts="true"
          aria-label={
            repeat === "off"
              ? "Enable repeat all"
              : repeat === "all"
                ? "Enable repeat one"
                : "Disable repeat"
          }
          className={`${bottomPlayerTransportControlClassName} inline-flex items-center justify-center ${repeat !== "off" ? bottomPlayerActiveTransportControlClassName : ""}`}
          onClick={toggleRepeat}
          whileHover={playerControlHover}
          whileTap={playerControlTap}
          transition={playerControlTransition}
        >
          {repeat === "one" ? (
            <Repeat1 className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
          ) : (
            <Repeat className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
          )}
        </motion.button>
      ) : null}
    </div>
  );

  const utilityControls = (
    <div className={utilityClassName}>
      <div className="bottom-player-utility-actions flex items-center gap-2.5">
        {!compactShell ? (
          <Suspense fallback={<UtilityControlFallback />}>
            <LazyPlayerSettings />
          </Suspense>
        ) : null}
        <MotionButton
          allowGlobalShortcuts
          variant="ghost"
          size="icon"
          aria-label="Open queue"
          title="Open queue"
          className={utilityControlClassName}
          onClick={() => handleRightPanelToggle("queue")}
          whileHover={getControlHover(motionEnabled, websiteMode)}
          whileTap={getControlTap(motionEnabled, websiteMode)}
          transition={motionProfile.spring.control}
        >
          <ListMusic className="h-5 w-5" absoluteStrokeWidth />
        </MotionButton>
        <MotionButton
          allowGlobalShortcuts
          variant="ghost"
          size="icon"
          aria-label="Open lyrics"
          title="Open lyrics"
          className={utilityControlClassName}
          onClick={() => handleRightPanelToggle("lyrics")}
          whileHover={getControlHover(motionEnabled, websiteMode)}
          whileTap={getControlTap(motionEnabled, websiteMode)}
          transition={motionProfile.spring.control}
        >
          <Mic2 className="h-5 w-5" absoluteStrokeWidth />
        </MotionButton>
      </div>
      <div className="bottom-player-volume flex items-center gap-1.5 -ml-0.5">
        <MotionButton
          allowGlobalShortcuts
          variant="ghost"
          size="icon"
          aria-label={volume === 0 ? "Unmute" : "Mute"}
          title={volume === 0 ? "Unmute" : "Mute"}
          className={utilityControlClassName}
          onClick={() => setVolume(volume > 0 ? 0 : 1)}
          whileHover={getControlHover(motionEnabled, websiteMode)}
          whileTap={getControlTap(motionEnabled, websiteMode)}
          transition={motionProfile.spring.control}
        >
          {volume === 0 ? (
            <VolumeX className="h-5 w-5" absoluteStrokeWidth />
          ) : volume < 0.5 ? (
            <Volume1 className="h-5 w-5" absoluteStrokeWidth />
          ) : (
            <Volume2 className="h-5 w-5" absoluteStrokeWidth />
          )}
        </MotionButton>
        <VolumeBar ariaLabel="Playback volume" volume={volume} onChange={setVolume} className="w-32" />
      </div>
    </div>
  );

  if (useMobilePhoneLayout) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 48, opacity: 0 }}
          transition={motionProfile.spring.shell}
          className={`bottom-player-shell bottom-player-shell-${bottomPlayerStyle} relative z-20 isolate shrink-0 overflow-hidden border-t border-white/12 !shadow-[0_-32px_110px_rgba(0,0,0,0.88),0_-12px_32px_rgba(0,0,0,0.42)]`}
          style={{ "--player-progress": playerProgressPercent } as CSSProperties}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`player-ambient-mobile-${currentTrack.id}`}
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
              initial={motionEnabled ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              exit={motionEnabled ? { opacity: 0 } : undefined}
              transition={{
                duration: motionEnabled ? motionProfile.duration.base : 0,
                ease: motionProfile.ease.smooth,
              }}
            >
              <img
                src={artworkUrl}
                alt=""
                loading="eager"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover opacity-28 blur-[42px] saturate-[1.15]"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(180deg, hsl(var(--player-waveform) / 0.1), transparent 24%),
linear-gradient(180deg, hsl(0 0% 9% / 0.84), hsl(0 0% 4% / 0.96) 58%, hsl(0 0% 2% / 0.98) 100%)`,
                }}
              />
            </motion.div>
          </AnimatePresence>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[3px]"
            style={{
              background:
                "linear-gradient(90deg, hsl(var(--player-waveform) / 0.95), hsl(var(--dynamic-accent) / 0.9))",
              width: "var(--player-progress)",
            }}
          />

          <TrackContextMenu
            track={currentTrack}
            contentClassName={`bottom-player-context-menu rounded-[28px] border-white/12 bg-[hsl(0_0%_12%/0.92)] shadow-[0_24px_72px_rgba(0,0,0,0.42)] ${allowHeavyBlur ? "backdrop-blur-[24px]" : ""}`}
            itemClassName="rounded-[18px]"
            separatorClassName="bg-white/12"
          >
            <div
              className="relative z-10 flex flex-col px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3"
              data-testid="bottom-player-body"
              onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
                if (!isTouchCapableDevice || (event.pointerType && event.pointerType !== "touch")) return;
                const target = event.target instanceof Element ? event.target : null;
                const trackSwipeRegion = target?.closest(TRACK_SWIPE_REGION_SELECTOR);

                if (!trackSwipeRegion && target?.closest(FULLSCREEN_SWIPE_IGNORE_SELECTOR)) {
                  return;
                }

                swipeSessionRef.current = {
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  lastX: event.clientX,
                  lastY: event.clientY,
                  gesture: "pending",
                  trackSwipeEnabled: Boolean(trackSwipeRegion),
                };
              }}
              onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
                const session = swipeSessionRef.current;
                if (!session || session.pointerId !== event.pointerId) return;

                session.lastX = event.clientX;
                session.lastY = event.clientY;

                const deltaX = event.clientX - session.startX;
                const deltaY = event.clientY - session.startY;
                const absDeltaX = Math.abs(deltaX);
                const absDeltaY = Math.abs(deltaY);

                if (session.gesture === "pending") {
                  if (absDeltaX < FULLSCREEN_SWIPE_LOCK_PX && absDeltaY < FULLSCREEN_SWIPE_LOCK_PX) {
                    return;
                  }

                  if (session.trackSwipeEnabled && absDeltaX >= FULLSCREEN_SWIPE_LOCK_PX && absDeltaX > absDeltaY) {
                    session.gesture = "track-skip";
                  } else if (absDeltaY >= FULLSCREEN_SWIPE_LOCK_PX && absDeltaY > absDeltaX && deltaY < 0) {
                    session.gesture = "fullscreen";
                  } else if (absDeltaX >= FULLSCREEN_SWIPE_LOCK_PX || absDeltaY >= FULLSCREEN_SWIPE_LOCK_PX) {
                    clearSwipeSession();
                    return;
                  }
                }

                event.preventDefault();
              }}
              onPointerUp={(event: ReactPointerEvent<HTMLDivElement>) => {
                const session = swipeSessionRef.current;
                if (!session || session.pointerId !== event.pointerId) return;

                const deltaX = session.lastX - session.startX;
                const deltaY = session.lastY - session.startY;
                const gesture = session.gesture;
                clearSwipeSession();

                if (gesture === "track-skip") {
                  if (Math.abs(deltaX) <= Math.abs(deltaY) || Math.abs(deltaX) < TRACK_SWIPE_COMMIT_PX) {
                    return;
                  }

                  if (deltaX < 0) {
                    next();
                  } else {
                    previous();
                  }
                  return;
                }

                if (gesture !== "fullscreen") return;
                if (Math.abs(deltaX) > Math.abs(deltaY) || deltaY > -FULLSCREEN_SWIPE_COMMIT_PX) {
                  return;
                }

                toggleFullScreen();
              }}
              onPointerCancel={(event: ReactPointerEvent<HTMLDivElement>) => {
                const session = swipeSessionRef.current;
                if (!session || session.pointerId !== event.pointerId) return;
                clearSwipeSession();
              }}
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="group/bottom-player-context flex min-w-0 flex-1 items-center gap-3 rounded-[24px] text-left"
                  data-track-swipe-region="true"
                  data-testid="bottom-player-context-trigger"
                  aria-label="Open fullscreen player"
                  onClick={toggleFullScreen}
                >
                  <motion.div
                    layoutId="player-artwork"
                    className={`bottom-player-artwork bottom-player-artwork-container overflow-hidden border border-white/10 shadow-[0_18px_36px_rgba(0,0,0,0.34)] ${
                      currentTrack.isVideo
                        ? "bottom-player-artwork-video h-16 w-[4.75rem] rounded-[1.35rem]"
                        : "bottom-player-artwork-square h-16 w-16 rounded-[1.35rem]"
                    }`}
                  >
                    <img
                      src={artworkUrl}
                      alt={currentTrack.title}
                      className="h-full w-full object-cover"
                    />
                  </motion.div>

                  <motion.div
                    key={`mobile-meta-${currentTrack.id}`}
                    className="bottom-player-meta min-w-0 flex-1"
                    initial={playerMotionEnabled ? { opacity: 0, y: 8 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    exit={playerMotionEnabled ? { opacity: 0, y: -6 } : undefined}
                    transition={{
                      duration: playerMotionEnabled ? motionProfile.duration.fast : 0,
                      ease: motionProfile.ease.smooth,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-[0.98rem] font-semibold leading-tight text-white">
                        {currentTrack.title}
                      </p>
                      {currentTrack.explicit && explicitBadgeVisibility === "show" ? (
                        <span className="flex-shrink-0 rounded-[4px] bg-white/12 px-1 py-0.5 text-[10px] font-bold uppercase leading-none text-white/70">
                          E
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <ArtistsLink
                        artists={currentTrack.artists}
                        name={currentTrack.artist}
                        artistId={currentTrack.artistId}
                        className="block min-w-0 truncate text-[0.88rem] leading-[1.15] text-white/62"
                      />
                      {displayedAudioQuality && qualityBadgeVisibility === "show" ? (
                        <QualityPicker>
                          <button
                            type="button"
                            className="player-quality-badge-trigger group/quality shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] transition-all hover:brightness-125 active:scale-95"
                            style={{
                              color: "hsl(var(--player-waveform))",
                              borderColor: "hsl(var(--player-waveform) / 0.24)",
                              backgroundColor: "hsl(var(--player-waveform) / 0.1)",
                            }}
                          >
                            {formatAudioQualityLabel(displayedAudioQuality)}
                            {["LOSSLESS", "MAX"].includes(displayedAudioQuality as string) ? " · FLAC" : ""}
                          </button>
                        </QualityPicker>
                      ) : null}

                    </div>
                  </motion.div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <motion.button
                    type="button"
                    data-allow-global-shortcuts="true"
                    aria-label={isPlaying ? "Pause playback" : "Resume playback"}
                    aria-busy={primaryTransportBusy || undefined}
                    className="bottom-player-control bottom-player-primary-control inline-flex h-[3.35rem] w-[3.35rem] items-center justify-center ring-2 ring-white/25 ring-inset bg-white text-[hsl(0_0%_8%)] shadow-[0_18px_38px_rgba(0,0,0,0.34)]"
                    onClick={togglePlay}
                    whileHover={playerControlHover}
                    whileTap={playerControlTap}
                    transition={playerControlTransition}
                  >
                    <PrimaryTransportGlyph
                      busyClassName="h-8 w-8"
                      isBusy={primaryTransportBusy}
                      isPlaying={isPlaying}
                      pauseClassName="h-5 w-5"
                      playClassName="h-5 w-5"
                    />
                  </motion.button>
                  <motion.button
                    type="button"
                    data-allow-global-shortcuts="true"
                    aria-label="Next track"
                    className="bottom-player-control inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/8 bg-white/6 text-white/84"
                    onClick={next}
                    whileHover={playerControlHover}
                    whileTap={playerControlTap}
                    transition={playerControlTransition}
                  >
                    <SkipForward className="h-5 w-5" absoluteStrokeWidth />
                  </motion.button>
                </div>
              </div>

              <PlayerSeekRow
                className="bottom-player-seek-row !px-0 !pb-0 pt-3"
                fallbackDuration={trackDuration}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                currentTrackId={currentTrack.id}
                motionEnabled={motionEnabled}
                motionProfile={motionProfile}
                onSeek={seek}
                preferLightweightPlaybackUi={touchPlaybackBatterySaverActive || preferLightweightMotion}
                timeLabelsPlacement={seekTimeLabelsPlacement}
                variant={seekbarStyle}
              />
            </div>
          </TrackContextMenu>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: isFullScreen ? 80 : 0, opacity: isFullScreen ? 0 : 1 }}
        exit={{ y: 48, opacity: 0 }}
        transition={motionProfile.spring.shell}
        className={`bottom-player-shell bottom-player-shell-${bottomPlayerStyle} bottom-player-shell-buttons-${playerButtonsLayout} bottom-player-touch-layout-${touchLayout} relative z-20 isolate h-auto min-h-0 shrink-0 overflow-hidden chrome-bar border-t border-white/10 !shadow-[0_-32px_110px_rgba(0,0,0,0.88),0_-12px_32px_rgba(0,0,0,0.42)] flex flex-col`}
        style={{ "--player-progress": playerProgressPercent } as CSSProperties}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`player-ambient-${currentTrack.id}`}
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            initial={motionEnabled ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={motionEnabled ? { opacity: 0 } : undefined}
            transition={{
              duration: motionEnabled ? motionProfile.duration.base : 0,
              ease: motionProfile.ease.smooth,
            }}
          >
            {allowHeavyBlur ? (
              <div className="shell-artwork-wash" aria-hidden="true">
                <img
                  src={artworkUrl}
                  alt=""
                  loading="eager"
                  decoding="async"
                />
              </div>
            ) : null}
            <div
              className="absolute inset-0"
              style={{
                background: isBlackBottomPlayer
                  ? "linear-gradient(180deg, hsl(0 0% 3%), hsl(0 0% 0%))"
                  : `radial-gradient(circle at 14% 18%, hsl(var(--player-waveform) / 0.28), transparent 34%),
radial-gradient(circle at 82% 120%, hsl(var(--player-waveform) / 0.18), transparent 42%),
linear-gradient(90deg, hsl(0 0% 100% / 0.04), transparent 18%, transparent 82%, hsl(0 0% 100% / 0.03)),
linear-gradient(180deg, hsl(0 0% 100% / 0.08), hsl(0 0% 3% / 0.22) 18%, hsl(0 0% 0% / 0.82) 100%)`,
                opacity: isBlackBottomPlayer ? 1 : allowShellAmbientMotion ? 0.92 : 0.84,
              }}
            />
          </motion.div>
        </AnimatePresence>

        <div
          aria-hidden="true"
          className="bottom-player-progress-bar pointer-events-none absolute inset-y-0 left-0 z-[1]"
          style={{
            width: "var(--player-progress)",
            background:
              "linear-gradient(90deg, hsl(var(--player-waveform) / 0.24), hsl(var(--player-waveform) / 0.16))",
          }}
        />

        <TrackContextMenu
          track={currentTrack}
          contentClassName={`bottom-player-context-menu rounded-[28px] border-white/12 bg-[hsl(0_0%_12%/0.9)] shadow-[0_24px_72px_rgba(0,0,0,0.42)] ${allowHeavyBlur ? "backdrop-blur-[24px]" : ""}`}
          itemClassName="rounded-[18px]"
          separatorClassName="bg-white/12"
        >
          <div
            className="bottom-player-body relative z-10 flex flex-col"
            data-testid="bottom-player-body"
            onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
              if (!isTouchCapableDevice || (event.pointerType && event.pointerType !== "touch")) return;
              const target = event.target instanceof Element ? event.target : null;
              const trackSwipeRegion = target?.closest(TRACK_SWIPE_REGION_SELECTOR);

              if (!trackSwipeRegion && target?.closest(FULLSCREEN_SWIPE_IGNORE_SELECTOR)) {
                return;
              }

              swipeSessionRef.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                lastX: event.clientX,
                lastY: event.clientY,
                gesture: "pending",
                trackSwipeEnabled: Boolean(trackSwipeRegion),
              };
            }}
            onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
              const session = swipeSessionRef.current;
              if (!session || session.pointerId !== event.pointerId) return;

              session.lastX = event.clientX;
              session.lastY = event.clientY;

              const deltaX = event.clientX - session.startX;
              const deltaY = event.clientY - session.startY;
              const absDeltaX = Math.abs(deltaX);
              const absDeltaY = Math.abs(deltaY);

              if (session.gesture === "pending") {
                if (absDeltaX < FULLSCREEN_SWIPE_LOCK_PX && absDeltaY < FULLSCREEN_SWIPE_LOCK_PX) {
                  return;
                }

                if (session.trackSwipeEnabled && absDeltaX >= FULLSCREEN_SWIPE_LOCK_PX && absDeltaX > absDeltaY) {
                  session.gesture = "track-skip";
                } else if (absDeltaY >= FULLSCREEN_SWIPE_LOCK_PX && absDeltaY > absDeltaX && deltaY < 0) {
                  session.gesture = "fullscreen";
                } else if (absDeltaX >= FULLSCREEN_SWIPE_LOCK_PX || absDeltaY >= FULLSCREEN_SWIPE_LOCK_PX) {
                  clearSwipeSession();
                  return;
                }
              }

              event.preventDefault();
            }}
            onPointerUp={(event: ReactPointerEvent<HTMLDivElement>) => {
              const session = swipeSessionRef.current;
              if (!session || session.pointerId !== event.pointerId) return;

              const deltaX = session.lastX - session.startX;
              const deltaY = session.lastY - session.startY;
              const gesture = session.gesture;
              clearSwipeSession();

              if (gesture === "track-skip") {
                if (Math.abs(deltaX) <= Math.abs(deltaY) || Math.abs(deltaX) < TRACK_SWIPE_COMMIT_PX) {
                  return;
                }

                if (deltaX < 0) {
                  next();
                } else {
                  previous();
                }
                return;
              }

              if (gesture !== "fullscreen") return;
              if (Math.abs(deltaX) > Math.abs(deltaY) || deltaY > -FULLSCREEN_SWIPE_COMMIT_PX) {
                return;
              }

              toggleFullScreen();
            }}
            onPointerCancel={(event: ReactPointerEvent<HTMLDivElement>) => {
              const session = swipeSessionRef.current;
              if (!session || session.pointerId !== event.pointerId) return;
              clearSwipeSession();
            }}
          >
            <div className={playerGridClassName}>
              <div className={nowPlayingClassName}>
                <div
                  className="group/bottom-player-context flex min-w-0 max-w-full items-center gap-2.5 rounded-[24px]"
                  data-track-swipe-region="true"
                  data-testid="bottom-player-context-trigger"
                >
                  <AnimatePresence mode="wait">
                    <motion.button
                      layoutId="player-artwork"
                      type="button"
                      aria-label="Open fullscreen player"
                      className={`bottom-player-artwork bottom-player-artwork-container border border-white/10 overflow-hidden shadow-[0_16px_30px_rgba(0,0,0,0.38)] cursor-pointer hover:brightness-110 transition shrink-0 ${
                        currentTrack.isVideo
                          ? "bottom-player-artwork-video h-12 w-20 rounded-full"
                          : "bottom-player-artwork-square h-14 w-14 rounded-full"
                      }`}
                      onClick={(event) => {
                        event.stopPropagation();
                        warmFullScreenPlayer();
                        toggleFullScreen();
                      }}
                      onMouseEnter={warmFullScreenPlayer}
                      onFocus={warmFullScreenPlayer}
                      onPointerDown={warmFullScreenPlayer}
                    >
                      <img
                        src={artworkUrl}
                        alt={currentTrack.title}
                        className="h-full w-full object-cover"
                      />
                    </motion.button>
                  </AnimatePresence>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`meta-${currentTrack.id}`}
                      className="bottom-player-meta min-w-0 max-w-full min-[1380px]:max-w-[330px] min-[1500px]:max-w-[350px]"
                      initial={playerMotionEnabled ? { opacity: 0, y: 8 } : false}
                      animate={{ opacity: 1, y: 0 }}
                      exit={playerMotionEnabled ? { opacity: 0, y: -6 } : undefined}
                      transition={{
                        duration: playerMotionEnabled ? motionProfile.duration.fast : 0,
                        ease: motionProfile.ease.smooth,
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className={`${titleLineMode === "double" ? "line-clamp-2" : "truncate"} text-sm font-semibold text-foreground leading-[1.1]`}>
                          {currentTrack.title}
                        </p>
                        {currentTrack.explicit && explicitBadgeVisibility === "show" ? (
                          <span className="flex-shrink-0 px-1 py-0.5 text-[10px] font-bold bg-muted-foreground/20 text-muted-foreground rounded-[2px] leading-none uppercase">
                            E
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                        <div className="min-w-0 flex-1">
                          <ArtistsLink
                            artists={currentTrack.artists}
                            name={currentTrack.artist}
                            artistId={currentTrack.artistId}
                            className="block min-w-0 truncate text-sm leading-[1.15]"
                          />
                        </div>
                        {displayedAudioQuality && !compactShell && qualityBadgeVisibility === "show" ? (
                          <QualityPicker>
                            <motion.button
                              type="button"
                              className="player-quality-badge shrink-0 self-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] transition-all hover:brightness-125 active:scale-95"
                              initial={playerMotionEnabled ? { opacity: 0, scale: 0.92 } : false}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={motionProfile.spring.control}
                              style={{
                                color: displayedAudioQuality === "MAX" ? "hsl(var(--dynamic-accent))" : "hsl(var(--player-waveform))",
                                borderColor:
                                  displayedAudioQuality === "MAX"
                                    ? "hsl(var(--dynamic-accent) / 0.2)"
                                    : "hsl(var(--player-waveform) / 0.2)",
                                backgroundColor:
                                  displayedAudioQuality === "MAX"
                                    ? "hsl(var(--dynamic-accent) / 0.1)"
                                    : "hsl(var(--player-waveform) / 0.1)",
                              }}
                            >
                              {formatAudioQualityLabel(displayedAudioQuality)}
                            </motion.button>
                          </QualityPicker>
                        ) : null}

                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <MotionButton
                  variant="ghost"
                  size="icon"
                  aria-label="Like track"
                  className={`${likeControlClassName} shrink-0 self-center`}
                  onClick={(event) => {
                    event.stopPropagation();
                    void toggleLike(currentTrack);
                  }}
                  whileHover={getControlHover(motionEnabled, websiteMode)}
                  whileTap={getControlTap(motionEnabled, websiteMode)}
                  transition={motionProfile.spring.control}
                >
                  <Heart className={`${likeIconClassName} transition-colors ${isLiked(currentTrack.id) ? "fill-current text-white" : "text-white/68 hover:text-white"}`} absoluteStrokeWidth />
                </MotionButton>
              </div>

              {transportControls}
              {utilityControls}
            </div>

            <PlayerSeekRow
              className="bottom-player-seek-row"
              fallbackDuration={trackDuration}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              currentTrackId={currentTrack.id}
              motionEnabled={motionEnabled}
              motionProfile={motionProfile}
              onSeek={seek}
              preferLightweightPlaybackUi={touchPlaybackBatterySaverActive || (preferLightweightMotion && !touchTabletViewport)}
              timeLabelsPlacement={seekTimeLabelsPlacement}
              variant={seekbarStyle}
            />
          </div>
        </TrackContextMenu>
      </motion.div>
    </AnimatePresence>
  );
}
