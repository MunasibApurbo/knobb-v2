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
import { Button } from "@/components/ui/button";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { usePlayer, usePlayerTimeline } from "@/contexts/PlayerContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { getAudioEngine } from "@/lib/audio/audioEngine";
import { extractDominantColor } from "@/lib/ui/colorExtractor";
import { buildTrackSharePath, navigateToTrackAlbum } from "@/lib/ui/mediaNavigation";
import { getMotionProfile } from "@/lib/ui/motion";
import {
  canUsePictureInPicture,
  isPictureInPictureActive,
  togglePictureInPicture,
} from "@/lib/ui/pictureInPicture";
import { getArtworkColorSampleUrl, getTrackArtworkUrl } from "@/lib/track/trackArtwork";
import { isTouchTabletViewport as isTouchTabletViewportWidthClass } from "@/lib/utils/touchTabletViewport";
import type { Track } from "@/types/music";
import { AnimatePresence, motion } from "framer-motion";
import {
  Heart,
  ListMusic,
  Mic2,
  PictureInPicture2,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from "@/lib/icons/lucide-wrapper";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { getYoutubeEmbedManager } from "@/lib/audio/youtubeEmbedManager";
import { useTouchCapableDevice } from "@/lib/utils/performanceProfile";

const LyricsPanel = lazy(() =>
  import("@/components/shell/LyricsPanel").then((module) => ({ default: module.LyricsPanel })),
);
const closeControlTransition = { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const };
const fullscreenShellTransition = {
  duration: 0.42,
  ease: [0.22, 1, 0.36, 1],
};

const FULLSCREEN_CONTROL_HIDE_DELAY_MS = 3000;
type LyricsAvailability = "loading" | "available" | "empty";

type FullScreenPlayerProps = {
  onExitComplete?: () => void;
};

import { useFullscreenSwipe } from "./useFullscreenSwipe";
const FULLSCREEN_EXIT_SWIPE_COMMIT_PX = 84;
const FULLSCREEN_EXIT_SWIPE_IGNORE_SELECTOR =
  "button, a, input, textarea, select, summary, [role='button'], [role='slider'], [data-radix-scroll-area-viewport], [data-prevent-fullscreen-swipe='true']";

import {
  isHexColor,
  hexToRgbaString,
  getInitialArtworkOverlayColor,
  hasYoutubeEmbedSource,
  isHslColorToken,
  setCachedArtworkOverlayColor,
  getCachedArtworkOverlayColor
} from "./utils";

export function FullScreenPlayer({ onExitComplete }: FullScreenPlayerProps) {
  const navigate = useNavigate();
  const {
    currentTrack,
    playbackMode,
    isLoading,
    isPlaying,
    togglePlay,
    next,
    previous,
    seek,
    isFullScreen,
    toggleFullScreen,
    setFullScreen,
    shuffle,
    toggleShuffle,
    repeat,
    toggleRepeat,
    playbackSpeed,
    openRightPanel,
  } = usePlayer();
  const { currentTime, duration } = usePlayerTimeline();
  const {
    lyricsSyncMode,
    seekbarStyle,
    showFullScreenLyrics,
    fullScreenBackgroundColor,
    fullScreenBackgroundCustomColor,
    fullScreenBackgroundBlur,
    fullScreenBackgroundDarkness,
  } = useSettings();
  const { isLiked, toggleLike } = useLikedSongs();
  const {
    allowHeavyBlur,
    motionEnabled,
    preferLightweightMotion,
    touchPlaybackBatterySaverActive,
    websiteMode,
    hasHoverCapablePointer,
  } = useMotionPreferences();
  const isTouchCapableDevice = useTouchCapableDevice();
  const motionProfile = getMotionProfile(websiteMode);
  const immersiveMotionEnabled = motionEnabled && !preferLightweightMotion;
  const videoHostRef = useRef<HTMLDivElement>(null);
  const closeFullScreen = () => setFullScreen(false);
  const { swipeHandlers } = useFullscreenSwipe({
    isTouchCapableDevice,
    closeFullScreen
  });
  const currentTrackId = currentTrack?.id ?? null;
  const artworkUrl = currentTrack ? getTrackArtworkUrl(currentTrack) : "/placeholder.svg";
  const currentTrackCanvasColor = currentTrack?.canvasColor ?? null;
  const [artworkOverlayColor, setArtworkOverlayColor] = useState<string | null>(() => getInitialArtworkOverlayColor(currentTrack, artworkUrl));
  const [hasMountedYoutubeEmbedFrame, setHasMountedYoutubeEmbedFrame] = useState(false);
  const [hasRenderedVideoFrame, setHasRenderedVideoFrame] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showArtworkControls, setShowArtworkControls] = useState(isTouchCapableDevice);
  const [lyricsAvailability, setLyricsAvailability] = useState<LyricsAvailability>("loading");
  const [isPictureInPictureOpen, setIsPictureInPictureOpen] = useState(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const primaryTransportBusy = isLoading && Boolean(currentTrack);
  const getFullscreenPictureInPictureMediaElement = useCallback(() => {
    if (currentTrack?.isVideo !== true || playbackMode === "youtube-embed") {
      return null;
    }

    const mediaElement = getAudioEngine().getMediaElement();
    return mediaElement instanceof HTMLVideoElement ? mediaElement : null;
  }, [currentTrack?.isVideo, playbackMode]);
  const fullscreenPictureInPictureMediaElement = getFullscreenPictureInPictureMediaElement();
  const canShowPictureInPictureControl = canUsePictureInPicture(fullscreenPictureInPictureMediaElement);



  useEffect(() => {
    const mediaElement = getFullscreenPictureInPictureMediaElement();
    if (!mediaElement) {
      setIsPictureInPictureOpen(false);
      return;
    }

    const syncPictureInPictureState = () => {
      setIsPictureInPictureOpen(isPictureInPictureActive(mediaElement));
    };

    syncPictureInPictureState();
    mediaElement.addEventListener("enterpictureinpicture", syncPictureInPictureState as EventListener);
    mediaElement.addEventListener("leavepictureinpicture", syncPictureInPictureState as EventListener);
    mediaElement.addEventListener("webkitpresentationmodechanged", syncPictureInPictureState as EventListener);

    return () => {
      mediaElement.removeEventListener("enterpictureinpicture", syncPictureInPictureState as EventListener);
      mediaElement.removeEventListener("leavepictureinpicture", syncPictureInPictureState as EventListener);
      mediaElement.removeEventListener("webkitpresentationmodechanged", syncPictureInPictureState as EventListener);
    };
  }, [getFullscreenPictureInPictureMediaElement]);

  const handleTogglePictureInPicture = useCallback(() => {
    const mediaElement = getFullscreenPictureInPictureMediaElement();
    if (!mediaElement) {
      return;
    }

    void togglePictureInPicture(mediaElement).then(() => {
      setIsPictureInPictureOpen(isPictureInPictureActive(mediaElement));
    });
  }, [getFullscreenPictureInPictureMediaElement]);

  useEffect(() => {
    const host = videoHostRef.current;
    const shouldAttachYoutubeEmbed =
      currentTrack?.isVideo === true
      && playbackMode === "youtube-embed"
      && hasYoutubeEmbedSource(currentTrack);
    if (!host || (!shouldAttachYoutubeEmbed && currentTrack?.isVideo !== true)) return;

    if (shouldAttachYoutubeEmbed) {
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
    if (!(mediaElement instanceof HTMLVideoElement)) return;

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
    mediaElement.addEventListener("loadeddata", requestPaintedFrame);
    mediaElement.addEventListener("canplay", requestPaintedFrame);
    mediaElement.addEventListener("playing", requestPaintedFrame);
    mediaElement.addEventListener("timeupdate", requestPaintedFrame);
    mediaElement.addEventListener("seeked", requestPaintedFrame);
    requestPaintedFrame();

    return () => {
      mediaElement.removeEventListener("loadeddata", requestPaintedFrame);
      mediaElement.removeEventListener("canplay", requestPaintedFrame);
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
  }, [
    currentTrack,
    currentTrack?.id,
    currentTrack?.isVideo,
    currentTrack?.source,
    currentTrack?.sourceId,
    playbackMode,
    artworkUrl,
  ]);

  useEffect(() => {
    const host = videoHostRef.current;
    const shouldShowYoutubeEmbedSurface = playbackMode === "youtube-embed" && hasYoutubeEmbedSource(currentTrack);
    if (!host || !shouldShowYoutubeEmbedSurface) {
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
  }, [currentTrack, currentTrack?.id, currentTrack?.source, currentTrack?.sourceId, playbackMode]);

  useEffect(() => {
    if (!isFullScreen) {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = null;
      }
      return;
    }

    const handleMouseMove = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, FULLSCREEN_CONTROL_HIDE_DELAY_MS);
    };

    window.addEventListener("mousemove", handleMouseMove);
    handleMouseMove();

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = null;
      }
    };
  }, [isFullScreen]);

  useEffect(() => {
    if (!isFullScreen) {
      setShowArtworkControls(false);
      return;
    }

    setShowArtworkControls(isTouchCapableDevice);
  }, [isFullScreen, isTouchCapableDevice, currentTrack?.id]);

  useEffect(() => {
    if (!isFullScreen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setFullScreen(false);
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [isFullScreen, setFullScreen]);

  useEffect(() => {
    if (!currentTrack?.id) return;
    setLyricsAvailability("loading");
  }, [currentTrack?.id, showFullScreenLyrics]);



  useEffect(() => {
    setHasRenderedVideoFrame(false);
  }, [playbackMode, currentTrack?.id, currentTrack?.isVideo, currentTrack?.source, currentTrack?.sourceId]);

  useEffect(() => {
    if (!currentTrackId) {
      setArtworkOverlayColor(null);
      return;
    }

    const cachedColor = getCachedArtworkOverlayColor(artworkUrl);
    const fallbackColor = cachedColor || (isHslColorToken(currentTrackCanvasColor) ? currentTrackCanvasColor : null);
    setArtworkOverlayColor(fallbackColor);

    if (
      cachedColor ||
      touchPlaybackBatterySaverActive ||
      fullScreenBackgroundColor !== "artwork"
    ) {
      return;
    }

    let cancelled = false;

    void extractDominantColor(getArtworkColorSampleUrl(artworkUrl)).then((color) => {
      if (cancelled || !color) {
        return;
      }

      setCachedArtworkOverlayColor(artworkUrl, color);
      setArtworkOverlayColor(color);
    });

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, currentTrackCanvasColor, currentTrackId, fullScreenBackgroundColor, touchPlaybackBatterySaverActive]);

  if (!currentTrack) return null;

  const normalizedBackgroundBlur = Math.min(Math.max(fullScreenBackgroundBlur, 0), 100);
  const normalizedBackgroundDarkness = Math.min(Math.max(fullScreenBackgroundDarkness, 0), 100);
  const effectiveBackgroundBlur = touchPlaybackBatterySaverActive ? 0 : normalizedBackgroundBlur;
  const fullscreenBackdropBlurPx = effectiveBackgroundBlur <= 0
    ? 0
    : allowHeavyBlur
      ? (24 * effectiveBackgroundBlur) / 100
      : (14 * effectiveBackgroundBlur) / 100;
  const fullscreenBackdropOverlayOpacity = Math.min(Math.max(normalizedBackgroundDarkness / 100, 0), 1);
  const fullscreenBackdropColor = fullScreenBackgroundColor === "artwork" && artworkOverlayColor
    ? `hsl(${artworkOverlayColor} / ${fullscreenBackdropOverlayOpacity})`
    : fullScreenBackgroundColor === "custom" && isHexColor(fullScreenBackgroundCustomColor)
      ? hexToRgbaString(fullScreenBackgroundCustomColor, fullscreenBackdropOverlayOpacity)
      : `rgba(0, 0, 0, ${fullscreenBackdropOverlayOpacity})`;
  const fullscreenShellStyle = {
    backgroundColor: fullscreenBackdropColor,
    backdropFilter: fullscreenBackdropBlurPx > 0 ? `blur(${fullscreenBackdropBlurPx}px)` : "none",
    WebkitBackdropFilter: fullscreenBackdropBlurPx > 0 ? `blur(${fullscreenBackdropBlurPx}px)` : "none",
  };
  const trackSharePath = buildTrackSharePath(currentTrack);
  const canOpenTrackView = Boolean(currentTrack.album || currentTrack.albumId || trackSharePath);
  const showLyricsColumn = showFullScreenLyrics && lyricsAvailability !== "empty";
  const isNativeVideoTrack = currentTrack.isVideo === true;
  const showsYoutubeEmbedSurface =
    isNativeVideoTrack
    && playbackMode === "youtube-embed"
    && hasYoutubeEmbedSource(currentTrack);
  const showsVideoSurface = isNativeVideoTrack || showsYoutubeEmbedSurface;
  const viewportWidth = typeof window === "undefined" ? 1440 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 900 : window.innerHeight;
  const screenWidth = typeof window === "undefined"
    ? viewportWidth
    : window.screen?.availWidth || window.screen?.width || viewportWidth;
  const screenHeight = typeof window === "undefined"
    ? viewportHeight
    : window.screen?.availHeight || window.screen?.height || viewportHeight;
  const isTouchTabletViewport = isTouchTabletViewportWidthClass({
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    touchCapable: isTouchCapableDevice,
    hasHoverCapablePointer,
  });
  const useTouchTabletLandscapeLayout = isTouchTabletViewport && viewportWidth > viewportHeight;
  const useMobilePhoneLayout = isTouchCapableDevice && !useTouchTabletLandscapeLayout;
  // Keep fullscreen entry/exit consistent across audio and video so the player
  // always feels like the same sheet rising from the bottom player.
  const shouldUseTransformShellMotion = motionEnabled;
  const useDesktopLyricsColumn = showLyricsColumn && !useMobilePhoneLayout;
  const useAudioLyricsSplitLayout = useDesktopLyricsColumn && !showsVideoSurface;
  const usePersistentTouchControls =
    isTouchCapableDevice &&
    !showsVideoSurface &&
    !useTouchTabletLandscapeLayout;
  const showMobileLyricsCard = useMobilePhoneLayout && showLyricsColumn && !showsVideoSurface;
  const fullScreenSeekTimeLabelsPlacement = usePersistentTouchControls ? "below" : "inline";
  const mediaColumnClassName = useAudioLyricsSplitLayout
    ? "w-full min-w-0 items-end justify-center px-0 pr-[clamp(1.5rem,4vw,4.5rem)]"
    : showLyricsColumn
    ? showsVideoSurface
      ? "w-[66vw] px-[4vw]"
      : "w-[52vw] pl-[5vw] pr-[3vw]"
    : showsVideoSurface
      ? "w-full max-w-[min(84vw,1280px)] px-0"
      : "w-full max-w-[min(52vw,62vh)] px-0";
  const mediaStackClassName = showsVideoSurface
    ? "w-full max-w-[1280px] gap-10"
    : useAudioLyricsSplitLayout
      ? "w-full max-w-[min(32rem,calc(50vw-7rem))] gap-6"
      : showLyricsColumn
        ? "w-full max-w-[min(45vw,55vh)] gap-10"
        : "w-full max-w-[min(52vw,62vh)] gap-10";
  const lyricsColumnClassName = showsVideoSurface
    ? "w-[min(27vw,31rem)] h-[min(78vh,56rem)] pr-[3.75vw] items-stretch justify-center"
    : useAudioLyricsSplitLayout
      ? "w-full min-w-0 h-[min(72vh,44rem)] items-start justify-center pl-[clamp(1.5rem,4vw,4.5rem)]"
      : "w-[min(28vw,35rem)] h-[min(64vh,40rem)] pr-[4.5vw] items-start justify-center";
  const lyricsContentClassName = showsVideoSurface
    ? "h-full w-full"
    : useAudioLyricsSplitLayout
      ? "h-full w-full max-w-[min(30rem,calc(50vw-7rem))]"
      : "h-full w-full max-h-[min(64vh,40rem)]";
  const lyricsViewportClassName = "h-full overflow-hidden";
  const lyricsViewportMask =
    "linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.12) 8%, rgba(0, 0, 0, 0.55) 16%, black 24%, black 76%, rgba(0, 0, 0, 0.55) 84%, rgba(0, 0, 0, 0.12) 92%, transparent 100%)";
  const lyricsViewportStyle = {
    WebkitMaskImage: lyricsViewportMask,
    maskImage: lyricsViewportMask,
  };
  const utilityControlClassName =
    "player-chrome-utility fullscreen-player-utility relative h-9 w-9 overflow-hidden rounded-full text-white/72 transition-colors hover:bg-white/10 hover:text-white";
  const mobileQuickActionClassName =
    "flex items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.08] px-4 py-3 text-sm font-medium text-white/90 transition-colors hover:bg-white/[0.12] hover:text-white";
  const likeIconClassName = "h-5 w-5";
  const fullscreenShellInitial = { opacity: 1, y: "100%", scale: 1 };
  const fullscreenShellAnimate = { opacity: 1, y: 0, scale: 1 };
  const fullscreenShellExit = { opacity: 1, y: "100%", scale: 1 };
  const fullscreenShellMotionClassName = shouldUseTransformShellMotion
    ? "will-change-[transform,opacity] backface-hidden"
    : "will-change-[opacity]";
  const fullscreenShellMotionTransition = shouldUseTransformShellMotion
    ? fullscreenShellTransition
    : { duration: motionEnabled ? 0.18 : 0.22, ease: "easeOut" as const };
  const handleBackdropClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    closeFullScreen();
  };
  const handleTrackTitleClick = async () => {
    const openedAlbum = currentTrack.album || currentTrack.albumId
      ? await navigateToTrackAlbum(currentTrack, navigate)
      : false;

    if (!openedAlbum && trackSharePath) {
      navigate(trackSharePath);
    }
  };
  const handleOpenQueue = () => {
    openRightPanel("queue");
  };
  const handleOpenLyrics = () => {
    openRightPanel("lyrics");
  };
  const fullscreenTransportButtons = (
    <>
      <button
        type="button"
        onClick={toggleShuffle}
        aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"}
        className={`${bottomPlayerTransportControlClassName} fullscreen-player-control inline-flex items-center justify-center ${shuffle ? bottomPlayerActiveTransportControlClassName : ""}`}
      >
        <Shuffle className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
      </button>
      <button
        type="button"
        onClick={previous}
        aria-label="Previous track"
        className={`${bottomPlayerTransportControlClassName} fullscreen-player-control inline-flex items-center justify-center`}
      >
        <SkipBack className={bottomPlayerSkipIconClassName} absoluteStrokeWidth />
      </button>
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause playback" : "Resume playback"}
        aria-busy={primaryTransportBusy || undefined}
        className={`${bottomPlayerPrimaryTransportControlClassName} inline-flex items-center justify-center`}
      >
        <PrimaryTransportGlyph
          busyClassName="h-10 w-10"
          isBusy={primaryTransportBusy}
          isPlaying={isPlaying}
          pauseClassName={bottomPlayerPauseIconClassName}
          playClassName={bottomPlayerPlayIconClassName}
        />
      </button>
      <button
        type="button"
        onClick={next}
        aria-label="Next track"
        className={`${bottomPlayerTransportControlClassName} fullscreen-player-control inline-flex items-center justify-center`}
      >
        <SkipForward className={bottomPlayerSkipIconClassName} absoluteStrokeWidth />
      </button>
      <button
        type="button"
        onClick={toggleRepeat}
        aria-label={
          repeat === "off"
            ? "Enable repeat all"
            : repeat === "all"
              ? "Enable repeat one"
              : "Disable repeat"
        }
        className={`${bottomPlayerTransportControlClassName} fullscreen-player-control inline-flex items-center justify-center ${repeat !== "off" ? bottomPlayerActiveTransportControlClassName : ""}`}
      >
        {repeat === "one" ? (
          <Repeat1 className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
        ) : (
          <Repeat className={bottomPlayerTransportIconClassName} absoluteStrokeWidth />
        )}
      </button>
    </>
  );

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {isFullScreen && (
        <motion.div
          initial={fullscreenShellInitial}
          animate={fullscreenShellAnimate}
          exit={fullscreenShellExit}
          transition={fullscreenShellMotionTransition}
          onClick={handleBackdropClick}
          className={`fixed inset-0 z-[100] flex flex-col overflow-hidden text-white fullscreen-player-shell ${fullscreenShellMotionClassName} ${!showControls ? "cursor-none" : "cursor-default"}`}
          style={fullscreenShellStyle}
          data-testid="fullscreen-player-shell"
          data-fullscreen-overlay-color={
            fullScreenBackgroundColor === "artwork"
              ? artworkOverlayColor ?? ""
              : fullScreenBackgroundColor === "custom" && isHexColor(fullScreenBackgroundCustomColor)
                ? fullScreenBackgroundCustomColor
                : "black"
          }
          {...swipeHandlers}
        >
          {!useMobilePhoneLayout ? (
            <motion.div
              initial={immersiveMotionEnabled ? { opacity: 0, y: -24, scale: 0.92 } : false}
              animate={{
                opacity: showControls ? 1 : 0,
                y: immersiveMotionEnabled ? (showControls ? 0 : -14) : 0,
                scale: immersiveMotionEnabled ? (showControls ? 1 : 0.96) : 1,
              }}
              exit={immersiveMotionEnabled ? { opacity: 0, y: -24, scale: 0.92 } : undefined}
              transition={immersiveMotionEnabled ? closeControlTransition : { duration: 0.16 }}
              className="absolute top-0 right-0 z-50 p-8 pointer-events-none lg:p-12"
            >
              <motion.div
                initial={false}
                animate={{
                  rotate: immersiveMotionEnabled ? (showControls ? 0 : -10) : 0,
                  scale: immersiveMotionEnabled ? (showControls ? 1 : 0.96) : 1,
                }}
                exit={immersiveMotionEnabled ? { rotate: -10, scale: 0.96 } : undefined}
                transition={immersiveMotionEnabled ? closeControlTransition : { duration: 0.16 }}
                className="pointer-events-auto"
              >
                {canShowPictureInPictureControl ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={isPictureInPictureOpen ? "Exit picture in picture" : "Enter picture in picture"}
                    title={isPictureInPictureOpen ? "Exit picture in picture" : "Enter picture in picture"}
                    className="h-12 w-12 rounded-full text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                    onClick={handleTogglePictureInPicture}
                  >
                    <PictureInPicture2 className="h-6 w-6" strokeWidth={1.75} />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close full screen"
                  title="Close full screen (Esc)"
                  className="group h-12 w-12 rounded-full text-white/40 transition-all hover:bg-white/10 hover:text-white"
                  onClick={closeFullScreen}
                >
                  <X className="h-7 w-7 transition-transform duration-300 group-hover:rotate-90" strokeWidth={1.75} />
                </Button>
              </motion.div>
            </motion.div>
          ) : null}

          {/* Center-Anchored Layout */}
          <div
            onClick={handleBackdropClick}
            className={`relative min-h-0 flex-1 overflow-hidden ${
              useMobilePhoneLayout
                ? "flex"
                : useAudioLyricsSplitLayout
                ? "grid place-items-center px-[clamp(1.5rem,3vw,3rem)]"
                : "flex items-center justify-center"
            }`}
            data-testid="fullscreen-backdrop"
          >
            {useMobilePhoneLayout ? (
              <div
                data-testid="fullscreen-mobile-layout"
                className="relative flex h-full w-full flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-[calc(env(safe-area-inset-top)+0.75rem)]"
              >
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  <img
                    src={artworkUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-x-[-12%] top-[-12%] h-[56%] w-[124%] object-cover opacity-28 blur-[54px] saturate-[1.18]"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `radial-gradient(circle at 50% -10%, hsl(var(--player-waveform) / 0.18), transparent 32%),
linear-gradient(180deg, rgba(0, 0, 0, 0.06) 0%, rgba(0, 0, 0, 0.42) 36%, rgba(0, 0, 0, 0.9) 100%)`,
                    }}
                  />
                </div>

                <div className="relative z-10 mx-auto mb-4 h-1.5 w-12 rounded-full bg-white/24" aria-hidden="true" />

                <div className="relative z-10 mb-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {canShowPictureInPictureControl ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={isPictureInPictureOpen ? "Exit picture in picture" : "Enter picture in picture"}
                        title={isPictureInPictureOpen ? "Exit picture in picture" : "Enter picture in picture"}
                        className="h-11 w-11 rounded-full border border-white/12 bg-white/[0.08] text-white/80 transition-colors hover:bg-white/14 hover:text-white"
                        onClick={handleTogglePictureInPicture}
                      >
                        <PictureInPicture2 className="h-5 w-5" strokeWidth={1.75} />
                      </Button>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Close full screen"
                    title="Close full screen (Esc)"
                    className="group h-11 w-11 rounded-full border border-white/12 bg-white/[0.08] text-white/80 transition-colors hover:bg-white/14 hover:text-white"
                    onClick={closeFullScreen}
                  >
                    <X className="h-5 w-5 transition-transform duration-300 group-hover:rotate-90" strokeWidth={1.8} />
                  </Button>
                </div>

                <div className="relative z-10 flex min-h-0 flex-1 flex-col">
                  <motion.div
                    data-testid="fullscreen-media-column"
                    initial={immersiveMotionEnabled ? { opacity: 0, y: 18 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={immersiveMotionEnabled ? { delay: 0.06, duration: 0.3, ease: [0.22, 1, 0.36, 1] } : undefined}
                    className="mx-auto w-full max-w-[23rem]"
                  >
                    <motion.div
                      onMouseEnter={() => setShowArtworkControls(true)}
                      onMouseLeave={() => setShowArtworkControls(false)}
                      initial={motionEnabled ? { opacity: 1 } : false}
                      animate={{ opacity: 1 }}
                      exit={motionEnabled ? { opacity: 1 } : undefined}
                      className={`group relative w-full overflow-hidden rounded-[var(--panel-radius)] border border-white/10 shadow-[0_40px_100px_rgba(0,0,0,0.6)] ${
                        showsYoutubeEmbedSurface ? "bg-black" : "bg-black/40 will-change-transform backface-hidden"
                      } ${
                        showsVideoSurface ? "aspect-video" : "aspect-square"
                      }`}
                      style={showsYoutubeEmbedSurface ? { transform: "none" } : undefined}
                    >
                      {showsYoutubeEmbedSurface && artworkUrl ? (
                        <img
                          src={artworkUrl}
                          alt=""
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                            hasMountedYoutubeEmbedFrame ? "opacity-0" : "opacity-100"
                          }`}
                        />
                      ) : isNativeVideoTrack && artworkUrl ? (
                        <img
                          src={artworkUrl}
                          alt=""
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                            hasRenderedVideoFrame ? "opacity-0" : "opacity-100"
                          }`}
                        />
                      ) : null}
                      <div
                        ref={videoHostRef}
                        className={`${showsYoutubeEmbedSurface ? "" : "pointer-events-none "}h-full w-full bg-black ${showsVideoSurface ? "" : "hidden"}`}
                        aria-hidden={!showsVideoSurface}
                      />
                      {!showsVideoSurface && (
                        <img src={artworkUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
                      )}
                    </motion.div>
                  </motion.div>

                  <motion.div
                    initial={immersiveMotionEnabled ? { opacity: 0, y: 12 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={immersiveMotionEnabled ? { delay: 0.14, duration: 0.34, ease: [0.22, 1, 0.36, 1] } : undefined}
                    className="relative z-10 mt-6 space-y-2"
                  >
                    <div className="flex items-start gap-4">
                      <div className="min-w-0 flex-1">
                        {canOpenTrackView ? (
                          <button
                            type="button"
                            onClick={() => void handleTrackTitleClick()}
                            className="min-w-0 text-left text-[2rem] font-black leading-[0.94] tracking-tight text-white/94 transition-colors hover:text-white"
                          >
                            <span className="line-clamp-2">{currentTrack.title}</span>
                          </button>
                        ) : (
                          <h1 className="min-w-0 text-[2rem] font-black leading-[0.94] tracking-tight text-white/94 line-clamp-2">
                            {currentTrack.title}
                          </h1>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleLike(currentTrack)}
                        aria-label={isLiked(currentTrack.id) ? "Remove from liked songs" : "Add to liked songs"}
                        className="h-11 w-11 shrink-0 rounded-full border border-white/10 bg-white/[0.06] text-white/72 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Heart
                          className={`h-5 w-5 transition-colors ${isLiked(currentTrack.id) ? "fill-current text-white" : "text-white/68 hover:text-white"}`}
                          absoluteStrokeWidth
                        />
                      </Button>
                    </div>
                    <div className="line-clamp-1 text-base font-semibold tracking-tight text-white/58">
                      <ArtistsLink
                        artists={currentTrack.artists?.map((artist) => ({
                          id: artist.id,
                          name: artist.name,
                          source: currentTrack.source ?? "tidal",
                        }))}
                        name={currentTrack.artist}
                        artistId={currentTrack.artistId}
                        source={currentTrack.source ?? "tidal"}
                        truncate={false}
                        onClick={() => {
                          if (isFullScreen) {
                            toggleFullScreen();
                          }
                        }}
                        className="text-white/58 transition-colors [&>span>span:hover]:text-white/78"
                      />
                    </div>
                  </motion.div>

                  <div
                    data-testid="fullscreen-touch-controls"
                    data-prevent-fullscreen-swipe="true"
                    className="relative z-10 flex flex-col gap-4 pt-5"
                  >
                    <PlayerSeekRow
                      className="!px-0 !pb-0"
                      currentTrackId={currentTrack.id}
                      fallbackDuration={duration}
                      isPlaying={isPlaying}
                      motionEnabled={motionEnabled}
                      motionProfile={motionProfile}
                      onSeek={seek}
                      playbackSpeed={playbackSpeed}
                      preferLightweightPlaybackUi={touchPlaybackBatterySaverActive || (preferLightweightMotion && !isTouchTabletViewport)}
                      timeLabelsPlacement="below"
                      variant={seekbarStyle}
                    />
                    <div className="flex items-center justify-center gap-3">
                      {fullscreenTransportButtons}
                    </div>
                  </div>

                  <div className="relative z-10 mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-label="Open lyrics"
                      className={mobileQuickActionClassName}
                      onClick={handleOpenLyrics}
                    >
                      <Mic2 className="h-4 w-4" absoluteStrokeWidth />
                      <span>Lyrics</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Open queue"
                      className={mobileQuickActionClassName}
                      onClick={handleOpenQueue}
                    >
                      <ListMusic className="h-4 w-4" absoluteStrokeWidth />
                      <span>Queue</span>
                    </button>
                  </div>

                  {showMobileLyricsCard ? (
                    <div
                      data-testid="fullscreen-mobile-lyrics-card"
                      className="relative z-10 mt-4 min-h-0 flex-1 overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] p-4 shadow-[0_24px_72px_rgba(0,0,0,0.24)]"
                    >
                      <div className="h-full overflow-hidden">
                        <Suspense fallback={<div className="text-xl font-bold opacity-20">Loading lyrics...</div>}>
                              <LyricsPanel
                                track={currentTrack}
                                currentTime={lyricsSyncMode === "follow" ? currentTime : 0}
                                onSeek={seek}
                                density="immersive"
                                hideEmptyState
                                onAvailabilityChange={setLyricsAvailability}
                              />
                        </Suspense>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1" />
                  )}
                </div>
              </div>
            ) : (
            <>
            {!useAudioLyricsSplitLayout ? (
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0 border-r border-transparent" />
            ) : null}
            {useAudioLyricsSplitLayout ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[clamp(2rem,7vh,5rem)] left-1/2 hidden w-px -translate-x-1/2 bg-white/8 lg:block"
              />
            ) : null}
            <div
              data-testid="fullscreen-layout-shell"
              className={
                useAudioLyricsSplitLayout
                  ? "grid h-full w-full max-w-[min(96vw,140rem)] grid-cols-2 items-center gap-0"
                  : "contents"
              }
            >
                  <motion.div
                    data-testid="fullscreen-media-column"
                    initial={immersiveMotionEnabled ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={immersiveMotionEnabled ? { delay: 0.08, duration: 0.28, ease: [0.22, 1, 0.36, 1] } : undefined}
                    className={`flex flex-col transition-[transform,opacity,flex-basis,width] duration-300 ease-out min-h-0 z-10 ${mediaColumnClassName}`}
                  >
                    <div className={`flex flex-col transition-[transform,opacity,width,max-width] duration-300 ease-out ${mediaStackClassName}`}>
                      {/* 1. Red Area: Artwork / Video */}
                      <motion.div
                        onMouseEnter={() => setShowArtworkControls(true)}
                        onMouseLeave={() => setShowArtworkControls(false)}
                        initial={motionEnabled ? { opacity: 1 } : false}
                        animate={{ opacity: 1 }}
                        exit={motionEnabled ? { opacity: 1 } : undefined}
                        className={`group relative w-full overflow-hidden rounded-[24px] shadow-[0_40px_100px_rgba(0,0,0,0.6)] ${
                          showsYoutubeEmbedSurface ? "bg-black" : "bg-black/40 will-change-transform backface-hidden"
                        } ${
                          showsVideoSurface ? "aspect-video" : "aspect-square"
                        }`}
                        style={showsYoutubeEmbedSurface ? { transform: "none" } : undefined}
                      >
                        {showsYoutubeEmbedSurface && artworkUrl ? (
                          <img
                            src={artworkUrl}
                            alt=""
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                              hasMountedYoutubeEmbedFrame ? "opacity-0" : "opacity-100"
                            }`}
                          />
                        ) : isNativeVideoTrack && artworkUrl ? (
                          <img
                            src={artworkUrl}
                            alt=""
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                              hasRenderedVideoFrame ? "opacity-0" : "opacity-100"
                            }`}
                          />
                        ) : null}
                        <div 
                          ref={videoHostRef} 
                          className={`${showsYoutubeEmbedSurface ? "" : "pointer-events-none "}h-full w-full bg-black ${showsVideoSurface ? "" : "hidden"}`} 
                          aria-hidden={!showsVideoSurface}
                        />
                        {!showsVideoSurface && (
                          <img src={artworkUrl} alt={currentTrack.title} className="h-full w-full object-cover" />
                        )}

                        <motion.div
                          initial={false}
                          animate={{ opacity: showArtworkControls ? 1 : 0 }}
                          transition={{ duration: immersiveMotionEnabled ? 0.24 : 0.12, ease: "easeOut" }}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: allowHeavyBlur
                              ? "linear-gradient(180deg, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.12) 34%, rgba(0, 0, 0, 0.36) 58%, rgba(0, 0, 0, 0.82) 100%)"
                              : "linear-gradient(180deg, rgba(0, 0, 0, 0.06) 0%, rgba(0, 0, 0, 0.1) 34%, rgba(0, 0, 0, 0.3) 58%, rgba(0, 0, 0, 0.72) 100%)",
                            boxShadow: allowHeavyBlur
                              ? "inset 0 -56px 140px rgba(0, 0, 0, 0.56)"
                              : "inset 0 -28px 72px rgba(0, 0, 0, 0.46)",
                          }}
                        />

                        <motion.div
                          initial={false}
                          animate={{ opacity: showArtworkControls ? 1 : 0 }}
                          transition={{ duration: immersiveMotionEnabled ? 0.24 : 0.12, ease: "easeOut" }}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]"
                          style={{
                            background: "linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.22) 24%, rgba(0, 0, 0, 0.58) 68%, rgba(0, 0, 0, 0.88) 100%)",
                          }}
                        />

                        {!usePersistentTouchControls ? (
                          <>
                            <motion.div 
                              initial={immersiveMotionEnabled ? { opacity: 0, y: 24 } : false}
                              animate={{ 
                                opacity: showArtworkControls ? 1 : (immersiveMotionEnabled ? 0 : 0), 
                                y: showArtworkControls ? 0 : (immersiveMotionEnabled ? 12 : 20) 
                              }}
                              transition={{ 
                                duration: immersiveMotionEnabled ? 0.32 : 0.12, 
                                ease: "easeOut",
                                delay: immersiveMotionEnabled && showArtworkControls ? 0 : 0.15 
                              }}
                              className="absolute bottom-0 inset-x-0 p-10 flex items-center justify-center gap-8 bg-black/18 pointer-events-none"
                            >
                              <div className="pointer-events-auto flex items-center justify-center gap-8">
                                {fullscreenTransportButtons}
                              </div>
                            </motion.div>

                            {/* Overlay Seekbar (Blue Area) */}
                            <motion.div
                              initial={false}
                              animate={{ opacity: showArtworkControls ? 1 : 0, y: showArtworkControls ? 0 : 10 }}
                              transition={{ duration: immersiveMotionEnabled ? 0.22 : 0.12 }}
                              className="absolute bottom-28 inset-x-0 px-10 pointer-events-none"
                              style={{
                                filter: showArtworkControls ? "drop-shadow(0 8px 24px rgba(0, 0, 0, 0.55))" : "none",
                              }}
                            >
                              <PlayerSeekRow
                                className="!px-0 !pb-0 pointer-events-auto"
                                currentTrackId={currentTrack.id}
                                fallbackDuration={duration}
                                isPlaying={isPlaying}
                                motionEnabled={motionEnabled}
                                motionProfile={motionProfile}
                                onSeek={seek}
                                playbackSpeed={playbackSpeed}
                                preferLightweightPlaybackUi={touchPlaybackBatterySaverActive || (preferLightweightMotion && !isTouchTabletViewport)}
                                timeLabelsPlacement={fullScreenSeekTimeLabelsPlacement}
                                variant={seekbarStyle}
                              />
                            </motion.div>
                          </>
                        ) : null}
                      </motion.div>

                      {usePersistentTouchControls ? (
                        <div
                          data-testid="fullscreen-touch-controls"
                          data-prevent-fullscreen-swipe="true"
                          className="flex flex-col gap-4 px-1 pt-4"
                        >
                          <PlayerSeekRow
                            className="!px-0 !pb-0"
                            currentTrackId={currentTrack.id}
                            fallbackDuration={duration}
                            isPlaying={isPlaying}
                            motionEnabled={motionEnabled}
                            motionProfile={motionProfile}
                            onSeek={seek}
                            playbackSpeed={playbackSpeed}
                            preferLightweightPlaybackUi={touchPlaybackBatterySaverActive || (preferLightweightMotion && !isTouchTabletViewport)}
                            timeLabelsPlacement={fullScreenSeekTimeLabelsPlacement}
                            variant={seekbarStyle}
                          />
                          <div className="flex items-center justify-center gap-4">
                            {fullscreenTransportButtons}
                          </div>
                        </div>
                      ) : null}

                      {/* 2. Green Area: Metadata */}
                      <motion.div 
                        initial={immersiveMotionEnabled ? { opacity: 0, y: 12 } : false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={immersiveMotionEnabled ? { delay: 0.22, duration: 0.44, ease: [0.22, 1, 0.36, 1] } : undefined}
                        className={`w-full text-left ${useAudioLyricsSplitLayout ? "space-y-2 pl-0" : "space-y-1 pl-1"}`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="min-w-0 flex-1">
                            {canOpenTrackView ? (
                              <button
                                type="button"
                                onClick={() => void handleTrackTitleClick()}
                                className="min-w-0 text-left text-[1.65rem] font-black leading-[0.96] tracking-tight text-white/92 drop-shadow-2xl transition-colors hover:text-white hover:underline hover:decoration-white/55 hover:underline-offset-4 lg:text-[2.35rem]"
                              >
                                <span className="line-clamp-2">{currentTrack.title}</span>
                              </button>
                            ) : (
                              <h1 className="min-w-0 text-[1.65rem] font-black tracking-tight lg:text-[2.35rem] line-clamp-2 drop-shadow-2xl leading-[0.96] text-white/92">
                                {currentTrack.title}
                              </h1>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleLike(currentTrack)}
                            aria-label={isLiked(currentTrack.id) ? "Remove from liked songs" : "Add to liked songs"}
                            className={`${utilityControlClassName} mt-1 shrink-0`}
                          >
                            <Heart
                              className={`${likeIconClassName} transition-colors ${isLiked(currentTrack.id) ? "fill-current text-white" : "text-white/68 hover:text-white"}`}
                              absoluteStrokeWidth
                            />
                          </Button>
                        </div>
                        <div className="line-clamp-1 text-sm font-bold tracking-tight text-white/50 lg:text-[0.98rem]">
                          <ArtistsLink
                            artists={currentTrack.artists?.map((artist) => ({
                              id: artist.id,
                              name: artist.name,
                              source: currentTrack.source ?? "tidal",
                            }))}
                            name={currentTrack.artist}
                            artistId={currentTrack.artistId}
                            source={currentTrack.source ?? "tidal"}
                            truncate={false}
                            onClick={() => {
                              if (isFullScreen) {
                                toggleFullScreen();
                              }
                            }}
                            className="text-white/50 transition-colors [&>span>span:hover]:text-white/78"
                          />
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>

                  {/* Right Column: Lyrics (Pink Area) */}
                  {showFullScreenLyrics && useDesktopLyricsColumn ? (
                    <motion.div
                      data-testid="fullscreen-lyrics-column"
                      initial={immersiveMotionEnabled ? { opacity: 0, x: 24 } : false}
                      animate={{ opacity: 1, x: 0 }}
                      transition={immersiveMotionEnabled ? { delay: 0.16, duration: 0.52, ease: [0.22, 1, 0.36, 1] } : undefined}
                      className={`flex flex-col transition-[transform,opacity,flex-basis,width] duration-300 ease-out z-10 ${lyricsColumnClassName}`}
                    >
                      <motion.div
                        initial={immersiveMotionEnabled ? { opacity: 0, x: 40 } : false}
                        animate={{ opacity: 1, x: 0 }}
                        exit={immersiveMotionEnabled ? { opacity: 0, x: 40 } : undefined}
                        transition={{ delay: immersiveMotionEnabled ? 0.06 : 0, duration: immersiveMotionEnabled ? 0.36 : 0.16 }}
                        className={`flex h-full flex-col transition-[transform,opacity,width,max-width] duration-300 ease-out ${lyricsContentClassName}`}
                      >
                        <div data-testid="fullscreen-lyrics-viewport" className={lyricsViewportClassName} style={lyricsViewportStyle}>
                          <div className="h-full overflow-hidden">
                            <Suspense fallback={<div className="text-2xl font-bold opacity-20">Loading lyrics...</div>}>
                              <LyricsPanel
                                track={currentTrack}
                                currentTime={lyricsSyncMode === "follow" ? currentTime : 0}
                                onSeek={seek}
                                density={showsVideoSurface ? "compact" : "immersive"}
                                hideEmptyState
                                onAvailabilityChange={setLyricsAvailability}
                              />
                            </Suspense>
                          </div>
                        </div>
                      </motion.div>
                    </motion.div>
                  ) : null}
                </div>
            </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
