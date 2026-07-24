import type { AppLanguage } from "@/contexts/LanguageContext";
import type { AudioQuality } from "@/contexts/player/playerTypes";
import type { TrackSource } from "@/lib/utils/librarySources";
import type { Track } from "@/types/music";

type FixedAudioQuality = Exclude<AudioQuality, "AUTO">;
type AudioQualitySource = TrackSource | "qobuz";

const FIXED_AUDIO_QUALITY_VALUES: readonly FixedAudioQuality[] = ["LOW", "MEDIUM", "HIGH", "LOSSLESS", "MAX"];

export const AUDIO_QUALITY_VALUES: readonly AudioQuality[] = ["AUTO", "LOW", "MEDIUM", "HIGH", "LOSSLESS", "MAX"];

export type AudioQualityOption = {
  value: AudioQuality;
  label: string;
  tag: string;
};

type DisplayAudioQuality = AudioQuality | Track["audioQuality"] | null | undefined;

const AUDIO_QUALITY_LABELS: Record<AppLanguage, Record<AudioQuality, string>> = {
  en: {
    AUTO: "Auto",
    LOW: "Low",
    MEDIUM: "Normal",
    HIGH: "High",
    LOSSLESS: "Lossless",
    MAX: "Max",
  },
  bn: {
    AUTO: "অটো",
    LOW: "লো",
    MEDIUM: "নরমাল",
    HIGH: "হাই",
    LOSSLESS: "লসলেস",
    MAX: "ম্যাক্স",
  },
};

const SOURCE_AWARE_OPTION_LABELS: Partial<Record<AudioQualitySource, Partial<Record<AudioQuality, string>>>> = {
  tidal: {
    AUTO: "Auto (Adaptive)",
    LOW: "AAC 96kbps",
    HIGH: "AAC 320kbps",
    LOSSLESS: "Lossless (16-bit)",
    MAX: "Hi-Res Lossless (24-bit)",
  },
  qobuz: {
    AUTO: "Auto (Adaptive)",
    LOW: "AAC 96kbps",
    HIGH: "AAC 320kbps",
    LOSSLESS: "Lossless (16-bit)",
    MAX: "Hi-Res Lossless (24-bit)",
  },
};

const AUDIO_QUALITY_RECOVERY_ORDER: Record<AudioQuality, FixedAudioQuality[]> = {
  AUTO: ["MAX", "LOSSLESS", "HIGH", "MEDIUM", "LOW"],
  LOW: ["LOW"],
  MEDIUM: ["MEDIUM", "LOW"],
  HIGH: ["HIGH", "MEDIUM", "LOW"],
  LOSSLESS: ["LOSSLESS", "HIGH", "MEDIUM", "LOW"],
  MAX: ["MAX", "LOSSLESS", "HIGH", "MEDIUM", "LOW"],
};

const GENERIC_AUDIO_QUALITY_TAGS: Record<AudioQuality, string> = {
  AUTO: "Adapts to the best stream the source can deliver",
  LOW: "Entry quality for limited bandwidth",
  MEDIUM: "Balanced stream with lower data use",
  HIGH: "High-quality compressed audio",
  LOSSLESS: "CD-quality lossless audio",
  MAX: "Highest quality the source can provide",
};

const SOURCE_AWARE_TAGS: Partial<Record<AudioQualitySource, Partial<Record<AudioQuality, string>>>> = {
  "youtube-music": {
    AUTO: "Adaptive streaming",
    LOW: "96 kbps compressed",
    MEDIUM: "160 kbps compressed",
    HIGH: "High quality audio",
  },
  tidal: {
    AUTO: "Adaptive quality",
    LOW: "Low",
    HIGH: "High",
    LOSSLESS: "CD-quality FLAC",
    MAX: "Hi-res FLAC",
  },
  qobuz: {
    AUTO: "Adaptive quality",
    LOW: "Low",
    HIGH: "High",
    LOSSLESS: "CD-quality FLAC",
    MAX: "Hi-res FLAC",
  },
};

export function isAudioQuality(value: unknown): value is AudioQuality {
  return typeof value === "string" && AUDIO_QUALITY_VALUES.includes(value as AudioQuality);
}

function getAudioQualityTag(
  quality: AudioQuality,
  source?: AudioQualitySource | null,
) {
  if (source && SOURCE_AWARE_TAGS[source]?.[quality]) {
    return SOURCE_AWARE_TAGS[source]?.[quality] || GENERIC_AUDIO_QUALITY_TAGS[quality];
  }

  return GENERIC_AUDIO_QUALITY_TAGS[quality];
}

function getAudioQualityOptionLabel(
  quality: AudioQuality,
  language: AppLanguage = "en",
  source?: AudioQualitySource | null,
) {
  if (source && SOURCE_AWARE_OPTION_LABELS[source]?.[quality]) {
    return SOURCE_AWARE_OPTION_LABELS[source]?.[quality] || AUDIO_QUALITY_LABELS[language][quality];
  }

  return AUDIO_QUALITY_LABELS[language][quality];
}

function getAudioQualityOption(
  value: AudioQuality,
  language: AppLanguage = "en",
  source?: AudioQualitySource | null,
): AudioQualityOption {
  return {
    value,
    label: getAudioQualityOptionLabel(value, language, source),
    tag: getAudioQualityTag(value, source),
  };
}

export function formatAudioQualityLabel(
  quality: DisplayAudioQuality,
  language: AppLanguage = "en",
  _source?: AudioQualitySource | null,
) {
  return isAudioQuality(quality) ? AUDIO_QUALITY_LABELS[language][quality] : AUDIO_QUALITY_LABELS[language].HIGH;
}

export function formatAudioQualityTag(
  quality: DisplayAudioQuality,
  source?: AudioQualitySource | null,
) {
  return isAudioQuality(quality) ? getAudioQualityTag(quality, source) : getAudioQualityTag("HIGH", source);
}

export function getAudioQualityTierFromResolvedLabel(
  label: string | null | undefined,
  _source?: AudioQualitySource | null,
): FixedAudioQuality | null {
  if (typeof label !== "string" || !label.trim()) {
    return null;
  }

  const normalized = label.trim().toLowerCase();
  if (normalized.includes("24-bit") || normalized.includes("24 bit")) {
    return "MAX";
  }

  if (normalized.includes("16-bit") || normalized.includes("16 bit")) {
    return "LOSSLESS";
  }

  if (normalized.includes("lossless") || normalized.includes("flac") || normalized.includes("alac")) {
    return "LOSSLESS";
  }

  const bitrateMatch = normalized.match(/(\d+(?:\.\d+)?)\s*kbps/i);
  const bitrateKbps = bitrateMatch ? Number.parseFloat(bitrateMatch[1]) : NaN;
  if (!Number.isFinite(bitrateKbps) || bitrateKbps <= 0) {
    return null;
  }

  if (bitrateKbps <= 96) return "LOW";
  if (bitrateKbps <= 160) return "MEDIUM";
  return "HIGH";
}

export function getAudioQualityOptions(language: AppLanguage = "en") {
  return AUDIO_QUALITY_VALUES.map((value) => getAudioQualityOption(value, language, null));
}

export function getSupportedAudioQualities(source: AudioQualitySource | null | undefined): readonly FixedAudioQuality[] {
  if (source === "youtube-music") {
    return ["LOW", "MEDIUM", "HIGH"];
  }

  if (source === "tidal" || source === "qobuz") {
    return ["LOW", "HIGH", "LOSSLESS", "MAX"];
  }

  return ["LOW", "MEDIUM", "HIGH"];
}

function getDisplayAudioQualitiesForSource(source: AudioQualitySource | null | undefined): readonly FixedAudioQuality[] {
  if (source === "tidal" || source === "qobuz") {
    return ["MAX", "LOSSLESS", "HIGH", "LOW"];
  }

  return getSupportedAudioQualities(source);
}

function getAutomaticAudioQualityForSource(source: AudioQualitySource | null | undefined): FixedAudioQuality {
  if (source === "tidal" || source === "qobuz") {
    return "LOSSLESS";
  }

  const supported = getSupportedAudioQualities(source);
  return supported[supported.length - 1] || "HIGH";
}

export function getEffectiveAudioQualityForSource(
  quality: AudioQuality,
  source: AudioQualitySource | null | undefined,
): FixedAudioQuality {
  if (quality === "AUTO") {
    return getAutomaticAudioQualityForSource(source);
  }

  const supported = getSupportedAudioQualities(source);
  if (supported.includes(quality)) {
    return quality;
  }

  if (source === "youtube-music") {
    return "HIGH";
  }

  if ((source === "tidal" || source === "qobuz") && quality === "MEDIUM") {
    return "HIGH";
  }

  return supported[supported.length - 1] || "HIGH";
}

export function getEffectivePlaybackQuality(
  quality: AudioQuality,
  source: AudioQualitySource | null | undefined,
  isVideo = false,
): AudioQuality {
  if (isVideo) {
    const supported = getSupportedAudioQualities(source);
    return supported[supported.length - 1] || "HIGH";
  }

  return getEffectiveAudioQualityForSource(quality, source);
}

export function getPlayableAudioQualityForTrack(
  quality: AudioQuality,
  source: AudioQualitySource | null | undefined,
  capability: AudioQuality | null | undefined,
  isVideo = false,
): AudioQuality {
  const effectiveQuality = getEffectivePlaybackQuality(quality, source, isVideo);
  if (isVideo || !capability) {
    return effectiveQuality;
  }

  const supported = getSupportedAudioQualities(source);
  const effectiveIndex = supported.indexOf(effectiveQuality);
  const capabilityIndex = supported.indexOf(getEffectiveAudioQualityForSource(capability, source));
  if (effectiveIndex < 0 || capabilityIndex < 0) {
    return effectiveQuality;
  }

  return supported[Math.min(effectiveIndex, capabilityIndex)] || effectiveQuality;
}

export function getAudioQualityOptionsForSource(
  source: AudioQualitySource | null | undefined,
  language: AppLanguage = "en",
) {
  return [
    getAudioQualityOption("AUTO", language, source),
    ...getDisplayAudioQualitiesForSource(source).map((value) => getAudioQualityOption(value, language, source)),
  ];
}

export function getHighestResolvedAudioQuality(
  labels: string[] | null | undefined,
  fallbackLabel?: string | null,
  source?: AudioQualitySource | null,
): FixedAudioQuality | null {
  const supported = getSupportedAudioQualities(source);
  const candidates = [
    ...(Array.isArray(labels) ? labels : []),
    ...(typeof fallbackLabel === "string" && fallbackLabel.trim() ? [fallbackLabel] : []),
  ];

  let highest: FixedAudioQuality | null = null;
  let highestIndex = -1;

  for (const candidate of candidates) {
    const tier = getAudioQualityTierFromResolvedLabel(candidate, source);
    if (!tier) continue;

    const tierIndex = supported.includes(tier)
      ? supported.indexOf(tier)
      : FIXED_AUDIO_QUALITY_VALUES.indexOf(tier);
    if (tierIndex > highestIndex) {
      highest = tier;
      highestIndex = tierIndex;
    }
  }

  return highest;
}

export function getAudioQualityOptionsForTrack(
  source: AudioQualitySource | null | undefined,
  capability: AudioQuality | null | undefined,
  language: AppLanguage = "en",
) {
  const supported = getSupportedAudioQualities(source);
  const maxSupportedQuality = capability
    ? getEffectiveAudioQualityForSource(capability, source)
    : supported[supported.length - 1];
  const maxIndex = supported.indexOf(maxSupportedQuality);
  const limited = maxIndex >= 0 ? supported.slice(0, maxIndex + 1) : supported;
  const displayOrder = getDisplayAudioQualitiesForSource(source).filter((value) => limited.includes(value));

  return [
    getAudioQualityOption("AUTO", language, source),
    ...displayOrder.map((value) => getAudioQualityOption(value, language, source)),
  ];
}

export function getRecoveryQualityOrder(quality: AudioQuality) {
  return AUDIO_QUALITY_RECOVERY_ORDER[quality];
}

export function getRecoveryQualityOrderForSource(
  quality: AudioQuality,
  source: AudioQualitySource | null | undefined,
) {
  const supported = getSupportedAudioQualities(source);
  const effectiveQuality = getEffectiveAudioQualityForSource(quality, source);

  return AUDIO_QUALITY_RECOVERY_ORDER[effectiveQuality].filter((candidate, index, collection) => (
    supported.includes(candidate) && collection.indexOf(candidate) === index
  ));
}
