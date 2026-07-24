import { useEffect, useRef, useState } from "react";

type UseSmoothedPlaybackTimeOptions = {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playbackSpeed?: number;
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
  isPlaying,
  playbackSpeed = 1,
}: UseSmoothedPlaybackTimeOptions) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safePlaybackSpeed = Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
  const reportedTime = clampPlaybackTime(currentTime, safeDuration);
  const [displayedTime, setDisplayedTime] = useState(reportedTime);
  const displayedTimeRef = useRef(reportedTime);
  const baselineTimeRef = useRef(reportedTime);
  const baselineTimestampRef = useRef(getPlaybackClockNow());

  useEffect(() => {
    const now = getPlaybackClockNow();
    const displayed = displayedTimeRef.current;
    const timeDelta = Math.abs(reportedTime - displayed);
    const shouldSnapToReported =
      !isPlaying
      || timeDelta >= SMOOTH_PLAYBACK_SEEK_THRESHOLD_SECONDS
      || reportedTime < displayed - SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS
      || reportedTime <= SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS
      || (safeDuration > 0 && safeDuration - reportedTime <= SMOOTH_PLAYBACK_BACKWARD_TOLERANCE_SECONDS);
    const nextBaselineTime = shouldSnapToReported
      ? reportedTime
      : Math.max(reportedTime, displayed);

    baselineTimeRef.current = nextBaselineTime;
    baselineTimestampRef.current = now;

    if (!shouldSnapToReported && nextBaselineTime <= displayed + SMOOTH_PLAYBACK_FRAME_EPSILON_SECONDS) {
      return;
    }

    displayedTimeRef.current = nextBaselineTime;
    setDisplayedTime(nextBaselineTime);
  }, [isPlaying, reportedTime, safeDuration]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!isPlaying) {
      return;
    }

    let frameId: number | null = null;

    const tick = () => {
      const elapsedSeconds = Math.max(0, (getPlaybackClockNow() - baselineTimestampRef.current) / 1000);
      const nextTime = clampPlaybackTime(
        baselineTimeRef.current + elapsedSeconds * safePlaybackSpeed,
        safeDuration,
      );

      if (Math.abs(nextTime - displayedTimeRef.current) >= SMOOTH_PLAYBACK_FRAME_EPSILON_SECONDS) {
        displayedTimeRef.current = nextTime;
        setDisplayedTime(nextTime);
      }

      if (safeDuration > 0 && nextTime >= safeDuration) {
        frameId = null;
        return;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [isPlaying, safeDuration, safePlaybackSpeed]);

  return clampPlaybackTime(displayedTime, safeDuration);
}
