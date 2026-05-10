import { motion } from "framer-motion";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { usePlayer } from "@/contexts/PlayerContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useOptionalLanguage } from "@/contexts/LanguageContext";
import { 
  getAudioQualityOptionsForSource, 
  formatAudioQualityLabel,
  formatAudioQualityTag,
  getSupportedAudioQualities,
  getEffectiveAudioQualityForSource,
  getHighestResolvedAudioQuality
} from "@/lib/audio/audioQuality";
import { getTrackSource } from "@/lib/utils/librarySources";
import { Volume2 } from "@/lib/icons/lucide-wrapper";
import type { AudioQuality } from "@/contexts/player/playerTypes";

type FixedAudioQuality = Exclude<AudioQuality, "AUTO">;

interface QualityPickerProps {
  children: React.ReactNode;
  className?: string;
}

export function QualityPicker({ children, className }: QualityPickerProps) {
  const { 
    quality, 
    setQuality, 
    currentTrack,
    resolvedAvailableAudioQualityLabels = [],
    resolvedAudioQualityLabel = null
  } = usePlayer();
  const { librarySource } = useSettings();
  const language = useOptionalLanguage()?.language ?? "en";
  
  const source = currentTrack ? getTrackSource(currentTrack) : librarySource;
  const shouldLimitTrackOptions = source !== "tidal" && source !== "qobuz";
  const qualityOptions = getAudioQualityOptionsForSource(source, language);
  const hasVerifiedStreamDetails = Boolean(
    (typeof resolvedAudioQualityLabel === "string" && resolvedAudioQualityLabel.trim())
      || resolvedAvailableAudioQualityLabels.length > 0,
  );
  
  // Track capability for "honesty"
  const trackCapability = currentTrack
    ? shouldLimitTrackOptions
      ? getHighestResolvedAudioQuality(
          resolvedAvailableAudioQualityLabels,
          resolvedAudioQualityLabel,
          source
        ) || currentTrack.audioQuality || null
      : null
    : null;

  const supported = getSupportedAudioQualities(source);
  const capabilityTier = trackCapability ? getEffectiveAudioQualityForSource(trackCapability as AudioQuality, source) : null;
  const capabilityIndex = capabilityTier ? supported.indexOf(capabilityTier) : supported.length - 1;

  const currentOption = qualityOptions.find(o => o.value === quality) || qualityOptions[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent 
        align="end" 
        side="top" 
        sideOffset={12}
        className="z-50 min-w-[340px] overflow-hidden rounded-[32px] border border-white/12 bg-[hsl(0_0%_8%/0.98)] p-5 shadow-[0_40px_80px_rgba(0,0,0,0.85)] backdrop-blur-3xl animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="mb-6 flex items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5">
              <Volume2 className="h-4 w-4 text-white/40" />
            </div>
            <span className="text-[14px] font-bold tracking-tight text-white/90">
              Audio quality
            </span>
          </div>
          <div className="rounded-full border border-white/10 bg-[hsl(var(--dynamic-accent)/0.15)] px-3.5 py-1">
            <span className="text-[10px] font-bold tracking-[0.02em] text-[hsl(var(--dynamic-accent))]">
              {formatAudioQualityLabel(quality, language, source)}
            </span>
          </div>
        </div>

        {/* Quality Options Grid */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2.5">
            {qualityOptions.map((option) => {
              const isActive = option.value === quality;
              const optionTier = isFixedAudioQuality(option.value) ? option.value : null;
              const optionIndex = optionTier ? supported.indexOf(optionTier) : -1;
              const isLimited = shouldLimitTrackOptions && optionTier && capabilityTier && optionIndex > capabilityIndex;
              
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setQuality(option.value as AudioQuality);
                  }}
                  className={classNames(
                    "group relative flex min-w-[150px] flex-grow flex-col items-center justify-center gap-0.5 rounded-[22px] border px-4 py-3.5 transition-all duration-300 active:scale-[0.96]",
                    isActive 
                      ? "border-transparent text-black shadow-[0_12px_30px_rgba(var(--dynamic-accent-rgb),0.3)]" 
                      : "border-white/10 bg-white/[0.04] text-white/70 hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
                  )}
                  style={isActive ? { backgroundColor: 'hsl(var(--dynamic-accent))' } : {}}
                >
                  {isActive && (
                    <motion.div
                      layoutId="quality-active-pill-v4"
                      className="absolute inset-0 z-[-1] rounded-[22px]"
                      style={{ backgroundColor: 'hsl(var(--dynamic-accent))' }}
                      transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
                    />
                  )}
                  <div className="flex items-center gap-1.5">
                    <span className="relative z-10 text-[13px] font-bold tracking-tight whitespace-nowrap">
                      {option.label}
                    </span>
                    {isLimited && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white/20" title="Limited by track capability" />
                    )}
                  </div>
                  {option.tag && (
                    <span className={classNames(
                      "relative z-10 text-[9px] font-bold uppercase tracking-[0.02em]",
                      isActive ? "text-black/40" : "text-white/25 group-hover:text-white/40"
                    )}>
                      {option.tag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer info - Honesty Section */}
        <div className="mt-6 border-t border-white/8 pt-5 px-1">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/30">
                Current Playback Fidelity
              </p>
              {trackCapability && (
                <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[9px] font-bold text-white/50">
                  {formatAudioQualityLabel(trackCapability as AudioQuality, language, source)}
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium leading-relaxed text-white/50">
              {!hasVerifiedStreamDetails && source !== "youtube-music"
                ? `Knobb requested ${formatAudioQualityLabel(quality, language, source)}, but this source has not verified the delivered stream details yet.`
                : isLimited(quality, capabilityTier, supported) 
                ? `You asked for ${formatAudioQualityLabel(quality, language, source)}, but this track currently tops out at ${formatAudioQualityLabel(capabilityTier as AudioQuality, language, source)}.`
                : `Current playback is aligned with your ${formatAudioQualityLabel(quality, language, source)} preference.`}
            </p>
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function isFixedAudioQuality(quality: AudioQuality): quality is FixedAudioQuality {
  return quality !== "AUTO";
}

function classNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function isLimited(quality: AudioQuality, capabilityTier: AudioQuality | null, supported: readonly FixedAudioQuality[]) {
  if (quality === "AUTO" || !capabilityTier) return false;
  const qIdx = supported.indexOf(quality);
  const cIdx = supported.indexOf(capabilityTier as FixedAudioQuality);
  return qIdx > cIdx;
}
