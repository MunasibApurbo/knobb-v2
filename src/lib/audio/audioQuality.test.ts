import {
  AUDIO_QUALITY_VALUES,
  formatAudioQualityLabel,
  formatAudioQualityTag,
  getAudioQualityOptions,
  getAudioQualityOptionsForTrack,
  getAudioQualityOptionsForSource,
  getHighestResolvedAudioQuality,
  getAudioQualityTierFromResolvedLabel,
  getEffectivePlaybackQuality,
  getEffectiveAudioQualityForSource,
  getPlayableAudioQualityForTrack,
  getRecoveryQualityOrder,
  getRecoveryQualityOrderForSource,
  isAudioQuality,
} from "@/lib/audio/audioQuality";

describe("audioQuality", () => {
  it("exposes the supported quality values in one place", () => {
    expect(AUDIO_QUALITY_VALUES).toEqual(["AUTO", "LOW", "MEDIUM", "HIGH", "LOSSLESS", "MAX"]);
  });

  it("validates known audio quality values", () => {
    expect(isAudioQuality("AUTO")).toBe(true);
    expect(isAudioQuality("LOSSLESS")).toBe(true);
    expect(isAudioQuality("ULTRA")).toBe(false);
    expect(isAudioQuality(null)).toBe(false);
  });

  it("formats user-facing labels by language", () => {
    expect(formatAudioQualityLabel("AUTO")).toBe("Auto");
    expect(formatAudioQualityLabel("LOSSLESS")).toBe("Lossless");
    expect(formatAudioQualityLabel("MAX")).toBe("Max");
    expect(formatAudioQualityLabel("LOW", "bn")).toBe("লো");
  });

  it("formats the technical quality tags", () => {
    expect(formatAudioQualityTag("AUTO")).toBe("Adapts to the best stream the source can deliver");
    expect(formatAudioQualityTag("HIGH")).toBe("High-quality compressed audio");
    expect(formatAudioQualityTag("LOSSLESS")).toBe("CD-quality lossless audio");
    expect(formatAudioQualityTag("MAX")).toBe("Highest quality the source can provide");
    expect(formatAudioQualityTag("HIGH", "tidal")).toBe("High Quality • AAC");
  });

  it("maps resolved stream labels into the app quality tiers", () => {
    expect(getAudioQualityTierFromResolvedLabel("AAC 69 kbps", "youtube-music")).toBe("LOW");
    expect(getAudioQualityTierFromResolvedLabel("AAC 128 kbps", "youtube-music")).toBe("MEDIUM");
    expect(getAudioQualityTierFromResolvedLabel("Opus 160 kbps", "youtube-music")).toBe("MEDIUM");
    expect(getAudioQualityTierFromResolvedLabel("Opus 251 kbps", "youtube-music")).toBe("HIGH");
    expect(getAudioQualityTierFromResolvedLabel("AAC 128 kbps", "tidal")).toBe("MEDIUM");
    expect(getAudioQualityTierFromResolvedLabel("AAC 512 kbps", "tidal")).toBe("HIGH");
    expect(getAudioQualityTierFromResolvedLabel("16-bit FLAC", "tidal")).toBe("LOSSLESS");
    expect(getAudioQualityTierFromResolvedLabel("24-bit FLAC", "tidal")).toBe("MAX");
    expect(getAudioQualityTierFromResolvedLabel("FLAC 900 kbps", "tidal")).toBe("LOSSLESS");
  });

  it("derives the highest real quality a track can provide from resolved stream labels", () => {
    expect(getHighestResolvedAudioQuality(["AAC 69 kbps", "AAC 128 kbps"], null, "youtube-music")).toBe("MEDIUM");
    expect(getHighestResolvedAudioQuality(["Opus 251 kbps", "AAC 128 kbps"], null, "youtube-music")).toBe("HIGH");
    expect(getHighestResolvedAudioQuality([], "AAC 69 kbps", "youtube-music")).toBe("LOW");
    expect(getHighestResolvedAudioQuality([], null, "youtube-music")).toBeNull();
  });

  it("builds select options from the shared labels", () => {
    expect(getAudioQualityOptions("en")).toEqual([
      { value: "AUTO", label: "Auto", tag: "Adapts to the best stream the source can deliver" },
      { value: "LOW", label: "Low", tag: "Entry quality for limited bandwidth" },
      { value: "MEDIUM", label: "Normal", tag: "Balanced stream with lower data use" },
      { value: "HIGH", label: "High", tag: "High-quality compressed audio" },
      { value: "LOSSLESS", label: "Lossless", tag: "CD-quality lossless audio" },
      { value: "MAX", label: "Max", tag: "Highest quality the source can provide" },
    ]);
  });

  it("returns the correct recovery order for playback fallback", () => {
    expect(getRecoveryQualityOrder("AUTO")).toEqual(["MAX", "LOSSLESS", "HIGH", "MEDIUM", "LOW"]);
    expect(getRecoveryQualityOrder("MAX")).toEqual(["MAX", "LOSSLESS", "HIGH", "MEDIUM", "LOW"]);
    expect(getRecoveryQualityOrder("MEDIUM")).toEqual(["MEDIUM", "LOW"]);
  });

  it("filters recovery order to source-supported qualities", () => {
    expect(getRecoveryQualityOrderForSource("AUTO", "youtube-music")).toEqual(["HIGH", "MEDIUM", "LOW"]);
    expect(getRecoveryQualityOrderForSource("HIGH", "youtube-music")).toEqual(["HIGH", "MEDIUM", "LOW"]);
    expect(getRecoveryQualityOrderForSource("MAX", "tidal")).toEqual(["MAX", "LOSSLESS", "HIGH", "LOW"]);
  });

  it("limits youtube music to actual supported audio tiers", () => {
    expect(getAudioQualityOptionsForSource("youtube-music")).toEqual([
      { value: "AUTO", label: "Auto", tag: "Adaptive streaming" },
      { value: "LOW", label: "Low", tag: "96 kbps compressed" },
      { value: "MEDIUM", label: "Normal", tag: "160 kbps compressed" },
      { value: "HIGH", label: "High", tag: "High quality audio" },
    ]);
  });

  it("uses source-aware quality wording for TIDAL playback", () => {
    expect(getAudioQualityOptionsForSource("tidal")).toEqual([
      { value: "AUTO", label: "Auto", tag: "Adaptive quality" },
      { value: "LOW", label: "96 kbps", tag: "Data Saver • AAC" },
      { value: "HIGH", label: "320 kbps", tag: "High Quality • AAC" },
      { value: "LOSSLESS", label: "Lossless", tag: "CD Quality • 16-bit FLAC" },
      { value: "MAX", label: "Max", tag: "Studio Quality • 24-bit FLAC" },
    ]);
  });

  it("maps unsupported requested qualities to the effective provider quality", () => {
    expect(getEffectiveAudioQualityForSource("AUTO", "youtube-music")).toBe("HIGH");
    expect(getEffectiveAudioQualityForSource("AUTO", "tidal")).toBe("LOSSLESS");
    expect(getEffectiveAudioQualityForSource("LOSSLESS", "youtube-music")).toBe("HIGH");
    expect(getEffectiveAudioQualityForSource("MAX", "youtube-music")).toBe("HIGH");
    expect(getEffectiveAudioQualityForSource("MEDIUM", "tidal")).toBe("HIGH");
  });

  it("treats video playback as the best quality each provider can offer by default", () => {
    expect(getEffectivePlaybackQuality("LOSSLESS", "tidal", true)).toBe("MAX");
    expect(getEffectivePlaybackQuality("MAX", "youtube-music", true)).toBe("HIGH");
    expect(getEffectivePlaybackQuality("LOSSLESS", "tidal", false)).toBe("LOSSLESS");
  });

  it("limits track options to the actual track capability", () => {
    expect(getAudioQualityOptionsForTrack("tidal", "LOSSLESS")).toEqual([
      { value: "AUTO", label: "Auto", tag: "Adaptive quality" },
      { value: "LOW", label: "96 kbps", tag: "Data Saver • AAC" },
      { value: "HIGH", label: "320 kbps", tag: "High Quality • AAC" },
      { value: "LOSSLESS", label: "Lossless", tag: "CD Quality • 16-bit FLAC" },
    ]);
  });

  it("caps the displayed playback quality to the current track capability", () => {
    expect(getPlayableAudioQualityForTrack("AUTO", "tidal", "LOSSLESS")).toBe("LOSSLESS");
    expect(getPlayableAudioQualityForTrack("LOSSLESS", "tidal", "HIGH")).toBe("HIGH");
    expect(getPlayableAudioQualityForTrack("MAX", "tidal", "LOSSLESS")).toBe("LOSSLESS");
    expect(getPlayableAudioQualityForTrack("LOW", "tidal", "LOSSLESS")).toBe("LOW");
  });
});
