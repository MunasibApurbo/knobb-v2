import { useEffect, useRef, useState } from "react";

type UseSmoothedPlaybackTimeOptions = {
  currentTime: number;
  duration: number;
  disabled?: boolean;
  isPlaying: boolean;
  liveTimeSource?: (() => number) | null;
  playbackSpeed?: number;
  updateIntervalMs?: number;
};

const SMOOTH_PLAYBACK_FRAME_EPSILON_SECONDS = 1 / 60;
const SMOOTH_PLAYBACK_SEEK_THRESHOLD_SECONDS = 1;
const SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS = 0.35;

function clampPlaybackTime(currentTime: number, duration: number) {
  if (!Number.isFinite(currentTime) || currentTime <= 0) {
    return 0;
  }

  if (Number.isFinite(duration) && duration > 0) {
    return Math.min(currentTime, duration);
  }

  return currentTime;
}

function getPlaybackClockNow() {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }

  return Date.now();
}

export function useSmoothedPlaybackTime({
  currentTime,
  duration,
  disabled = false,
  isPlaying,
  liveTimeSource = null,
  playbackSpeed = 1,
  updateIntervalMs,
}: UseSmoothedPlaybackTimeOptions) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safePlaybackSpeed = Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
  const usesCoarseUpdates =
    Number.isFinite(updateIntervalMs) &&
    (updateIntervalMs ?? 0) > 17;
  const reportedTime = clampPlaybackTime(currentTime, safeDuration);
  const [displayedTime, setDisplayedTime] = useState(reportedTime);
  const displayedTimeRef = useRef(reportedTime);
  const baselineTimeRef = useRef(reportedTime);
  const baselineTimestampRef = useRef(getPlaybackClockNow());
  const liveTimeSourceRef = useRef(liveTimeSource);

  useEffect(() => {
    liveTimeSourceRef.current = liveTimeSource;
  }, [liveTimeSource]);

  useEffect(() => {
    const now = getPlaybackClockNow();
    const displayed = displayedTimeRef.current;
    const liveTime = typeof liveTimeSource === "function"
      ? clampPlaybackTime(liveTimeSource(), safeDuration)
      : reportedTime;
    const referenceTime = isPlaying ? liveTime : reportedTime;
    const timeDelta = Math.abs(referenceTime - displayed);
    const shouldSnapToReported =
      !isPlaying
      || timeDelta >= SMOOTH_PLAYBACK_SEEK_THRESHOLD_SECONDS
      || referenceTime < displayed - SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS
      || referenceTime <= SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS
      || (safeDuration > 0 && safeDuration - referenceTime <= SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS);
    const nextBaselineTime = shouldSnapToReported
      ? referenceTime
      : Math.max(referenceTime, displayed);

    baselineTimeRef.current = nextBaselineTime;
    baselineTimestampRef.current = now;

    if (!shouldSnapToReported && nextBaselineTime <= displayed + SMOOTH_PLAYBACK_FRAME_EPSILON_SECONDS) {
      return;
    }

    displayedTimeRef.current = nextBaselineTime;
    setDisplayedTime(nextBaselineTime);
  }, [disabled, isPlaying, liveTimeSource, reportedTime, safeDuration]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (disabled || !isPlaying) {
      return;
    }

    let frameId: number | null = null;
    let timeoutId: number | null = null;

    const scheduleNextTick = (callback: () => void) => {
      if (usesCoarseUpdates) {
        timeoutId = window.setTimeout(callback, Math.max(32, Math.round(updateIntervalMs ?? 32)));
        return;
      }

      frameId = window.requestAnimationFrame(callback);
    };

    const tick = () => {
      const nextTime = typeof liveTimeSourceRef.current === "function"
        ? clampPlaybackTime(liveTimeSourceRef.current(), safeDuration)
        : clampPlaybackTime(
          baselineTimeRef.current + Math.max(0, (getPlaybackClockNow() - baselineTimestampRef.current) / 1000) * safePlaybackSpeed,
          safeDuration,
        );

      if (Math.abs(nextTime - displayedTimeRef.current) >= SMOOTH_PLAYBACK_FRAME_EPSILON_SECONDS) {
        displayedTimeRef.current = nextTime;
        setDisplayedTime(nextTime);
      }

      if (safeDuration > 0 && nextTime >= safeDuration) {
        frameId = null;
        timeoutId = null;
        return;
      }

      scheduleNextTick(tick);
    };

    scheduleNextTick(tick);

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [disabled, isPlaying, safeDuration, safePlaybackSpeed, updateIntervalMs, usesCoarseUpdates]);

  if (disabled) {
    return typeof liveTimeSource === "function" && isPlaying
      ? clampPlaybackTime(liveTimeSource(), safeDuration)
      : reportedTime;
  }

  return clampPlaybackTime(displayedTime, safeDuration);
}
