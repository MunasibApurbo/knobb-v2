import { useMemo } from "react";

import { useSettings } from "@/contexts/SettingsContext";
import {
  useHoverCapablePointer,
  useLowEndDevice,
  usePrefersReducedMotion,
  useStrongDesktopEffects,
  useTouchCapableDevice,
} from "@/lib/utils/performanceProfile";

export function useMotionPreferences() {
  const { animationsEnabled, blurEffects, websiteMode, animationMode, touchPlaybackBatterySaver } = useSettings();
  const prefersReducedMotion = usePrefersReducedMotion();
  const lowEndDevice = useLowEndDevice();
  const hasHoverCapablePointer = useHoverCapablePointer();
  const strongDesktopEffects = useStrongDesktopEffects();
  const touchCapableDevice = useTouchCapableDevice();

  return useMemo(() => {
    const baseMotionEnabled = animationsEnabled && animationMode !== "off" && !prefersReducedMotion;
    const reducedAnimationMode = animationMode === "reduced";
    const touchPlaybackBatterySaverActive = touchPlaybackBatterySaver === "on" && touchCapableDevice;
    const motionEnabled = baseMotionEnabled;
    const preferLightweightMotion =
      reducedAnimationMode ||
      lowEndDevice ||
      !strongDesktopEffects ||
      touchPlaybackBatterySaverActive;
    const canUsePremiumDesktopEffects =
      blurEffects &&
      animationMode === "full" &&
      strongDesktopEffects &&
      hasHoverCapablePointer &&
      !lowEndDevice &&
      !touchPlaybackBatterySaverActive;
    const allowDepthMotion =
      baseMotionEnabled &&
      animationMode === "full" &&
      strongDesktopEffects &&
      hasHoverCapablePointer &&
      !lowEndDevice &&
      !touchPlaybackBatterySaverActive;
    const allowAmbientMotion = false;
    const allowShellDepthMotion =
      baseMotionEnabled &&
      animationMode === "full" &&
      strongDesktopEffects &&
      hasHoverCapablePointer &&
      !lowEndDevice &&
      !touchPlaybackBatterySaverActive;
    const allowShellAmbientMotion = false;
    const allowHeavyBlur = canUsePremiumDesktopEffects;
    const allowRealtimeEffects =
      motionEnabled &&
      animationMode === "full" &&
      strongDesktopEffects &&
      hasHoverCapablePointer &&
      !lowEndDevice &&
      !touchPlaybackBatterySaverActive;
    const isRoundish = websiteMode === "roundish";
    const cardHoverProfile =
      !motionEnabled
        ? "static"
        : !hasHoverCapablePointer
          ? "static"
          : lowEndDevice
            ? "lite"
            : strongDesktopEffects && animationMode === "full"
              ? "premium"
              : "balanced";

    return {
      motionEnabled,
      allowDepthMotion,
      allowAmbientMotion,
      allowShellDepthMotion,
      allowShellAmbientMotion,
      allowHeavyBlur,
      allowRealtimeEffects,
      websiteMode,
      isRoundish,
      prefersReducedMotion,
      lowEndDevice,
      hasHoverCapablePointer,
      strongDesktopEffects,
      preferLightweightMotion,
      touchPlaybackBatterySaverActive,
      reducedAnimationMode,
      cardHoverProfile,
    };
  }, [animationsEnabled, animationMode, blurEffects, hasHoverCapablePointer, lowEndDevice, prefersReducedMotion, strongDesktopEffects, touchCapableDevice, touchPlaybackBatterySaver, websiteMode]);
}
