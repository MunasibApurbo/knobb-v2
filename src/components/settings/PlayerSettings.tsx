import { Settings2, AudioLines, Blend, Moon, Volume2, Music, Waves } from "@/lib/icons/lucide-wrapper";
import { usePlayer } from "@/contexts/PlayerContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { VolumeBar } from "@/components/player/VolumeBar";
import {
  formatAudioQualityLabel,
  getAudioQualityOptionsForSource,
  getHighestResolvedAudioQuality,
  getAudioQualityTierFromResolvedLabel,
  getEffectivePlaybackQuality,
  getPlayableAudioQualityForTrack,
  getSupportedAudioQualities,
} from "@/lib/audio/audioQuality";
import { getTrackSource } from "@/lib/utils/librarySources";

function getSleepTimerMinutesFromSliderValue(value: number) {
  const minutes = [0, 5, 10, 15, 20, 30, 45, 60];
  return minutes.reduce((prev, curr) => Math.abs(curr - value * 60) < Math.abs(prev - value * 60) ? curr : prev);
}

const settingsRowTitleClassName = "text-base font-medium text-white";
const settingsRowValueClassName = "text-sm font-bold";
const topLevelSectionClassName =
  "flex flex-col border-b border-border/10 px-4 py-4 transition-colors";
const optionButtonClassName =
  "rounded-full border px-3 py-1.5 text-xs font-semibold transition-[background-color,border-color,color,opacity,box-shadow]";

function getQualityRank(
  quality: ReturnType<typeof getSupportedAudioQualities>[number] | null | undefined,
  source: Parameters<typeof getSupportedAudioQualities>[0],
) {
  if (!quality) return -1;
  return getSupportedAudioQualities(source).indexOf(quality);
}

function SectionTitle({
  icon: Icon,
  title,
  value,
  action,
}: {
  icon: typeof AudioLines;
  title: string;
  value?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="w-[18px] h-[18px] text-foreground/55 transition-colors" />
        <span className={`${settingsRowTitleClassName} min-w-0 truncate transition-colors`}>{title}</span>
      </div>
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        {value ? (
          <span
            className={`${settingsRowValueClassName} max-w-[8.6rem] truncate rounded-full border border-white/8 bg-white/[0.04] px-2.5 py-1 text-right leading-none`}
            style={{ color: `hsl(var(--player-waveform))` }}
            title={value}
          >
            {value}
          </span>
        ) : null}
        {action}
      </div>
    </div>
  );
}

export function PlayerSettings() {
  const {
    currentTrack,
    crossfadeDuration,
    quality,
    resolvedAudioQuality,
    resolvedAudioQualityLabel,
    resolvedAvailableAudioQualityLabels,
    setCrossfadeDuration,
    setQuality,
    setSleepTimer,
    sleepTimerEndsAt,
    normalizationEnabled,
    setNormalizationEnabled,
    preservePitchEnabled,
    setPreservePitchEnabled,
    equalizerEnabled,
    setEqualizerEnabled,
  } = usePlayer();
  const { seekbarStyle } = useSettings();
  const { language } = useLanguage();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!sleepTimerEndsAt) return;

    setNow(Date.now());
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [sleepTimerEndsAt]);

  const sleepTimerMinutes = useMemo(() => {
    if (!sleepTimerEndsAt) return 0;
    return Math.max(0, Math.ceil((sleepTimerEndsAt - now) / 60000));
  }, [now, sleepTimerEndsAt]);

  const sleepTimerSliderValue = useMemo(() => {
    const minutes = [0, 5, 10, 15, 20, 30, 45, 60];
    const activeMinutes = sleepTimerMinutes;
    const closest = minutes.reduce((prev, curr) =>
      Math.abs(curr - activeMinutes) < Math.abs(prev - activeMinutes) ? curr : prev
    );
    return closest / 60;
  }, [sleepTimerMinutes]);
  const currentTrackSource = currentTrack ? getTrackSource(currentTrack) : null;
  const shouldLimitTrackOptions = currentTrackSource !== "tidal" && currentTrackSource !== "qobuz";
  const deliveredAudioQuality = useMemo(() => (
    getAudioQualityTierFromResolvedLabel(
      resolvedAudioQualityLabel,
      currentTrackSource,
    ) || resolvedAudioQuality || null
  ), [currentTrackSource, resolvedAudioQuality, resolvedAudioQualityLabel]);
  const catalogAudioCapability = useMemo(() => {
    const resolvedCapability = getHighestResolvedAudioQuality(
      resolvedAvailableAudioQualityLabels,
      null,
      currentTrackSource,
    );
    const catalogCapability = currentTrackSource === "tidal" || currentTrackSource === "qobuz"
      ? null
      : currentTrack?.audioQuality || null;

    return resolvedCapability || catalogCapability;
  }, [
    currentTrack?.audioQuality,
    currentTrackSource,
    resolvedAvailableAudioQualityLabels,
  ]);
  const effectiveRequestedQuality = useMemo(
    () => getEffectivePlaybackQuality(quality, currentTrackSource, currentTrack?.isVideo === true),
    [currentTrack?.isVideo, currentTrackSource, quality],
  );
  const currentTrackCapability = useMemo(() => {
    if (!currentTrack || currentTrack.isVideo === true) {
      return catalogAudioCapability;
    }

    if (!shouldLimitTrackOptions) {
      return catalogAudioCapability;
    }

    const deliveredRank = getQualityRank(deliveredAudioQuality, currentTrackSource);
    const requestedRank = getQualityRank(effectiveRequestedQuality, currentTrackSource);

    if (deliveredAudioQuality && deliveredRank >= 0 && requestedRank > deliveredRank) {
      return deliveredAudioQuality;
    }

    return catalogAudioCapability || deliveredAudioQuality;
  }, [
    catalogAudioCapability,
    currentTrack,
    currentTrackSource,
    deliveredAudioQuality,
    effectiveRequestedQuality,
    shouldLimitTrackOptions,
  ]);
  const displayedAudioQuality = resolvedAudioQuality
    || getPlayableAudioQualityForTrack(
      quality,
      currentTrackSource,
      currentTrackCapability,
      currentTrack?.isVideo === true,
    )
    || effectiveRequestedQuality;
  const displayedResolvedAudioTier = deliveredAudioQuality || displayedAudioQuality;
  const displayedAudioQualityLabel = formatAudioQualityLabel(displayedResolvedAudioTier, language, currentTrackSource);
  const audioQualityOptions = useMemo(
    () => getAudioQualityOptionsForSource(currentTrackSource, language),
    [currentTrackSource, language],
  );
  const currentTrackCapabilityRank = getQualityRank(currentTrackCapability, currentTrackSource);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Player settings"
          title="Player settings"
          className="player-chrome-utility relative h-9 w-9 overflow-hidden rounded-md text-white/68 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Settings2 className="h-5 w-5" absoluteStrokeWidth />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        data-native-scroll="true"
        className="player-settings-surface w-[18.5rem] max-w-[calc(100vw-1rem)] max-h-[min(82vh,36rem)] overflow-y-auto overscroll-contain [scrollbar-gutter:auto] border-white/12 p-0 text-white"
      >
        {currentTrack && currentTrack.isVideo !== true ? (
          <div className={`${topLevelSectionClassName} space-y-3`}>
            <SectionTitle
              icon={AudioLines}
              title="Audio Quality"
              value={displayedAudioQualityLabel}
            />
            <div className="flex flex-wrap gap-2">
              {audioQualityOptions.map((option) => {
                const active = option.value === displayedResolvedAudioTier;
                const requested = option.value === effectiveRequestedQuality;
                const optionRank = option.value === "AUTO"
                  ? -1
                  : getQualityRank(option.value, currentTrackSource);
                const unavailable = shouldLimitTrackOptions
                  && option.value !== "AUTO"
                  && currentTrackCapabilityRank >= 0
                  && optionRank > currentTrackCapabilityRank;
                const interactiveClass = unavailable
                  ? ""
                  : "player-settings-sweep menu-sweep-hover";
                const stateClass = active
                  ? "border-[hsl(var(--player-waveform))] bg-[hsl(var(--player-waveform))] text-black shadow-[0_0_0_1px_hsl(var(--player-waveform)/0.35)]"
                  : unavailable
                    ? "cursor-not-allowed border-white/5 bg-white/[0.018] text-white/24 opacity-60"
                    : requested
                      ? "border-[hsl(var(--player-waveform)/0.45)] bg-white/[0.045] text-white/86 shadow-[inset_0_0_0_1px_hsl(var(--player-waveform)/0.18)]"
                      : "border-white/10 bg-white/[0.04] text-white/72";
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={unavailable}
                    aria-disabled={unavailable}
                    data-audio-quality-state={active ? "playing" : requested ? "requested" : unavailable ? "unavailable" : "available"}
                    title={unavailable ? `${option.label} is not available for this stream` : option.label}
                    className={`${optionButtonClassName} ${interactiveClass} ${stateClass}`}
                    onClick={() => {
                      if (!unavailable) {
                        setQuality(option.value);
                      }
                    }}
                  >
                    <span className="block leading-tight">{option.label}</span>
                    {option.tag ? (
                      <span className="mt-0.5 block text-[10px] font-medium leading-tight opacity-70">
                        {option.tag}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className={`${topLevelSectionClassName} pb-3.5`}>
          <SectionTitle icon={Blend} title="Crossfade" value={`${crossfadeDuration}s`} />
          <VolumeBar
            ariaLabel="Crossfade duration"
            ariaValueText={(value) => {
              const seconds = Math.round(value * 20);
              return seconds === 0 ? "Crossfade off" : `${seconds} seconds`;
            }}
            volume={crossfadeDuration / 20}
            onChange={(v) => {
              const val = Math.round(v * 20);
              setCrossfadeDuration(val);
            }}
            className="w-full h-3 mt-2.5 opacity-90"
            variant={seekbarStyle}
          />
        </div>


        <div className="flex flex-col px-4 py-4 pb-3.5 transition-colors">
          <SectionTitle
            icon={Moon}
            title="Sleep Timer"
            value={sleepTimerMinutes > 0 ? `${sleepTimerMinutes}m` : "Off"}
          />
          <VolumeBar
            ariaLabel="Sleep timer"
            ariaValueText={(value) => {
              const minutes = getSleepTimerMinutesFromSliderValue(value);
              return minutes === 0 ? "Sleep timer off" : `${minutes} minutes`;
            }}
            volume={sleepTimerSliderValue}
            onChange={(v) => {
              const closest = getSleepTimerMinutesFromSliderValue(v);
              setSleepTimer(closest);
            }}
            className="w-full h-3 mt-2.5 opacity-90"
            variant={seekbarStyle}
          />
        </div>

      </DropdownMenuContent>
    </DropdownMenu>
  );
}
