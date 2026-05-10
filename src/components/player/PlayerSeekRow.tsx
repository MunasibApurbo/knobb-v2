import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { CSSProperties } from "react";

import { SeekSurface } from "@/components/player/SeekSurface";
import { usePlayer, usePlayerTimeline } from "@/contexts/PlayerContext";
import { useSmoothedPlaybackTime } from "@/hooks/player/useSmoothedPlaybackTime";
import { getAudioEngine } from "@/lib/audio/audioEngine";
import { getMotionProfile } from "@/lib/ui/motion";
import { formatDuration } from "@/lib/utils/utils";
import { getYoutubeEmbedManager } from "@/lib/audio/youtubeEmbedManager";

type SeekbarVariant = "visualizer" | "capsule" | "material";
const MATERIAL_TRACK_HEIGHT = 24;
const MATERIAL_TRACK_PADDING_X = 6;
const MATERIAL_TRACK_CENTER_Y = 12;
const MATERIAL_TRACK_WAVELENGTH = 30;
const MATERIAL_TRACK_AMPLITUDE = 3.4;
const MATERIAL_TRACK_SAMPLE_STEP = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function buildMaterialWavePath(
  startX: number,
  endX: number,
  centerY: number,
  amplitude: number,
  phaseOffset: number,
) {
  const width = Math.max(endX - startX, 0);
  if (width <= 0.01) {
    return {
      path: `M ${startX} ${centerY}`,
      endY: centerY,
    };
  }

  if (width < 10) {
    return {
      path: `M ${startX} ${centerY} L ${endX} ${centerY}`,
      endY: centerY,
    };
  }

  const pointCount = Math.max(Math.ceil(width / MATERIAL_TRACK_SAMPLE_STEP), 12);
  let path = "";
  let endY = centerY;

  for (let index = 0; index <= pointCount; index += 1) {
    const ratio = index / pointCount;
    const x = startX + (width * ratio);
    const waveAngle = (((x - startX) / MATERIAL_TRACK_WAVELENGTH) * Math.PI * 2) + phaseOffset;
    const y = centerY + (Math.sin(waveAngle) * amplitude);
    endY = y;
    path += `${index === 0 ? "M" : " L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }

  return {
    path,
    endY,
  };
}

function getMaterialSeekGeometry(
  progressRatio: number,
  isPlaying: boolean,
  displayedCurrentTime: number,
  trackWidth: number,
) {
  const safeTrackWidth = Math.max(trackWidth, MATERIAL_TRACK_PADDING_X * 2);
  const trackStartX = MATERIAL_TRACK_PADDING_X;
  const trackEndX = safeTrackWidth - MATERIAL_TRACK_PADDING_X;
  const clampedProgress = clamp(progressRatio, 0, 1);
  const thumbX = trackStartX + ((trackEndX - trackStartX) * clampedProgress);
  const waveAmplitude = isPlaying ? MATERIAL_TRACK_AMPLITUDE : MATERIAL_TRACK_AMPLITUDE * 0.9;
  const phaseOffset = isPlaying ? displayedCurrentTime * 7.5 : 0;
  const { path: activePath, endY: thumbY } = buildMaterialWavePath(
    trackStartX,
    thumbX,
    MATERIAL_TRACK_CENTER_Y,
    waveAmplitude,
    phaseOffset,
  );

  return {
    activePath,
    thumbX,
    thumbY,
  };
}

const LazyVisualizerSelector = lazy(async () => {
  const module = await import("@/components/visualizers/VisualizerSelector");
  return { default: module.VisualizerSelector };
});

type PlayerSeekRowProps = {
  className?: string;
  currentTrackId: string;
  fallbackDuration: number;
  isPlaying: boolean;
  motionEnabled: boolean;
  motionProfile: ReturnType<typeof getMotionProfile>;
  onSeek: (time: number) => void;
  playbackSpeed: number;
  preferLightweightPlaybackUi?: boolean;
  style?: CSSProperties;
  timeLabelsPlacement?: "inline" | "below";
  variant?: SeekbarVariant;
};

export function PlayerSeekRow({
  className,
  currentTrackId,
  fallbackDuration,
  isPlaying,
  motionEnabled,
  motionProfile,
  onSeek,
  playbackSpeed,
  preferLightweightPlaybackUi = false,
  style,
  timeLabelsPlacement = "inline",
  variant = "visualizer",
}: PlayerSeekRowProps) {
  const { playbackMode } = usePlayer();
  const { currentTime, duration: timelineDuration, pendingSeekTime } = usePlayerTimeline();
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const materialTrackRef = useRef<HTMLDivElement | null>(null);
  const [materialTrackWidth, setMaterialTrackWidth] = useState(240);
  const duration = timelineDuration || fallbackDuration;
  const liveTimeSource = useCallback(() => {
    return playbackMode === "youtube-embed"
      ? getYoutubeEmbedManager().getCurrentTime()
      : getAudioEngine().currentTime || currentTime;
  }, [currentTime, playbackMode]);
  const smoothedCurrentTime = useSmoothedPlaybackTime({
    currentTime,
    duration,
    disabled: preferLightweightPlaybackUi,
    isPlaying,
    liveTimeSource,
    playbackSpeed,
  });
  const displayedCurrentTime = previewTime ?? pendingSeekTime ?? smoothedCurrentTime;

  useEffect(() => {
    setPreviewTime(null);
  }, [currentTrackId]);

  useEffect(() => {
    const element = materialTrackRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const updateWidth = () => {
      const nextWidth = element.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setMaterialTrackWidth(nextWidth);
      }
    };

    updateWidth();

    const observer = new ResizeObserver(() => {
      updateWidth();
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const handleSeekPreview = useCallback((time: number) => {
    setPreviewTime(time);
  }, []);

  const handleSeekCommit = useCallback((time: number) => {
    setPreviewTime(null);
    onSeek(time);
  }, [onSeek]);

  const handleSeekCancel = useCallback(() => {
    setPreviewTime(null);
  }, []);

  const progressRatio = clamp(displayedCurrentTime / Math.max(duration, 1), 0, 1);
  const progressWidth = `${progressRatio * 100}%`;
  const effectiveVariant = variant === "visualizer" && preferLightweightPlaybackUi
    ? "capsule"
    : variant;
  const useCapsuleVariant = effectiveVariant === "capsule";
  const useMaterialVariant = effectiveVariant === "material";
  const useBelowLabels = timeLabelsPlacement === "below";
  const showTimeLabels = useBelowLabels || !useCapsuleVariant;
  const { activePath: materialActivePath, thumbX: materialThumbX, thumbY: materialThumbY } = useMemo(() => (
    getMaterialSeekGeometry(
      progressRatio,
      isPlaying,
      displayedCurrentTime,
      materialTrackWidth,
    )
  ), [displayedCurrentTime, isPlaying, materialTrackWidth, progressRatio]);
  const seekSurfaceClassName = useMaterialVariant
    ? "relative h-full cursor-pointer overflow-visible rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--player-waveform)/0.7)] focus-visible:ring-offset-2 focus-visible:ring-offset-black/40"
    : `relative h-full cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--player-waveform)/0.7)] focus-visible:ring-offset-2 focus-visible:ring-offset-black/40 ${useCapsuleVariant ? "rounded-full" : "rounded-[var(--micro-radius)]"}`;

  return (
    <div
      className={`flex shrink-0 px-4 pb-2 ${useBelowLabels ? "flex-col gap-2" : "items-center gap-3"} ${useCapsuleVariant ? "bottom-player-seek-row-capsule" : ""} ${useMaterialVariant ? "bottom-player-seek-row-material" : ""} ${className ?? ""}`}
      style={style}
    >
      {!useBelowLabels && showTimeLabels ? (
        <motion.span
          className="player-seek-time player-seek-time-current w-10 text-right font-mono text-xs font-semibold tabular-nums"
          style={{ color: "hsl(var(--player-waveform))" }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: motionEnabled ? motionProfile.duration.fast : 0 }}
        >
          {formatDuration(Math.floor(displayedCurrentTime))}
        </motion.span>
      ) : null}
      <motion.div
        key={`visualizer-${currentTrackId}`}
        className={`player-seek-visualizer relative h-10 ${useBelowLabels ? "w-full" : "flex-1"}`}
        initial={motionEnabled ? { opacity: 0.76, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: motionEnabled ? motionProfile.duration.base : 0,
          ease: motionProfile.ease.smooth,
        }}
      >
        <SeekSurface
          ariaLabel="Seek playback position"
          className={seekSurfaceClassName}
          currentTime={displayedCurrentTime}
          duration={duration}
          onSeek={handleSeekCommit}
          onSeekCancel={handleSeekCancel}
          onSeekPreview={handleSeekPreview}
        >
          {useCapsuleVariant ? (
            <div className="bottom-player-capsule-track flex h-full items-center rounded-full border border-white/8 bg-white/[0.08] px-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="relative h-[0.85rem] w-full overflow-hidden rounded-full bg-black/28">
                <div
                  className="bottom-player-capsule-fill absolute inset-y-0 left-0 rounded-full transition-[width] duration-100 ease-linear"
                  style={{
                    width: progressWidth,
                    backgroundColor: "hsl(var(--player-waveform) / 0.96)",
                    boxShadow: "0 0 14px hsl(var(--player-waveform) / 0.18)",
                  }}
                />
                <div className="absolute inset-0 rounded-full bg-white/5" />
              </div>
            </div>
          ) : useMaterialVariant ? (
            <div ref={materialTrackRef} className="bottom-player-material-track flex h-full items-center px-1">
              <svg
                aria-hidden="true"
                className="h-full w-full overflow-visible"
                viewBox={`0 0 ${Math.max(materialTrackWidth, 1)} ${MATERIAL_TRACK_HEIGHT}`}
              >
                <path
                  className="bottom-player-material-base-path"
                  d={`M ${Math.min(materialThumbX + 7, Math.max(materialTrackWidth - MATERIAL_TRACK_PADDING_X, MATERIAL_TRACK_PADDING_X))} ${MATERIAL_TRACK_CENTER_Y} L ${Math.max(materialTrackWidth - MATERIAL_TRACK_PADDING_X, MATERIAL_TRACK_PADDING_X)} ${MATERIAL_TRACK_CENTER_Y}`}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.22)"
                  strokeLinecap="round"
                  strokeWidth="3"
                />
                <path
                  className="bottom-player-material-glow-path"
                  d={materialActivePath}
                  fill="none"
                  stroke="hsl(var(--player-waveform) / 0.18)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="6"
                />
                <path
                  className="bottom-player-material-active-path"
                  d={materialActivePath}
                  fill="none"
                  stroke="hsl(var(--player-waveform) / 0.96)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="3"
                />
                <circle
                  cx={materialThumbX}
                  cy={materialThumbY}
                  r="8"
                  fill="hsl(var(--player-waveform) / 0.14)"
                />
                <circle
                  className="bottom-player-material-thumb"
                  cx={materialThumbX}
                  cy={materialThumbY}
                  r="6.5"
                  fill="hsl(var(--player-waveform))"
                  stroke="rgba(255, 255, 255, 0.28)"
                  strokeWidth="1"
                />
              </svg>
            </div>
          ) : (
            <Suspense
              fallback={(
                <div className="flex h-full items-center justify-center rounded-full bg-white/10">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full bg-[hsl(var(--player-waveform))] transition-all duration-100 ease-linear"
                      style={{ width: progressWidth }}
                    />
                  </div>
                </div>
              )}
            >
              <LazyVisualizerSelector
                className="h-full"
                currentTime={displayedCurrentTime}
                duration={duration}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                trackId={currentTrackId}
              />
            </Suspense>
          )}
        </SeekSurface>
      </motion.div>
      {!useBelowLabels && showTimeLabels ? (
        <span className="player-seek-time player-seek-time-duration w-10 font-mono text-xs text-white/62 tabular-nums">
          {formatDuration(Math.floor(duration))}
        </span>
      ) : null}
      {useBelowLabels && showTimeLabels ? (
        <div className="flex w-full items-center justify-between px-0.5">
          <span
            className="player-seek-time player-seek-time-current font-mono text-xs font-semibold tabular-nums"
            style={{ color: "hsl(var(--player-waveform))" }}
          >
            {formatDuration(Math.floor(displayedCurrentTime))}
          </span>
          <span className="player-seek-time player-seek-time-duration font-mono text-xs text-white/62 tabular-nums">
            {formatDuration(Math.floor(duration))}
          </span>
        </div>
      ) : null}
    </div>
  );
}
