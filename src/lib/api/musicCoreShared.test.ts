import { describe, expect, it } from "vitest";

import {
  API_FALLBACK_INSTANCE_VERSIONS,
  API_INSTANCE_POOL,
  QOBUZ_INSTANCE_POOL,
  STREAMING_FALLBACK_INSTANCE_VERSIONS,
  STREAMING_INSTANCE_POOL,
  isTrackUnavailable,
  type SourceTrack,
} from "@/lib/api/musicCoreShared";

const baseTrack: SourceTrack = {
  id: 1,
  title: "Track",
  duration: 180,
};

describe("musicCoreShared.isTrackUnavailable", () => {
  it("does not reject streamable catalog tracks just because browse flags are false", () => {
    expect(isTrackUnavailable({
      ...baseTrack,
      allowStreaming: false,
      streamReady: false,
    })).toBe(false);
  });

  it("still rejects explicitly unavailable tracks", () => {
    expect(isTrackUnavailable({
      ...baseTrack,
      isUnavailable: true,
    })).toBe(true);
  });

  it("still rejects placeholder unavailable titles", () => {
    expect(isTrackUnavailable({
      ...baseTrack,
      title: "Unavailable",
    })).toBe(true);
  });
});

describe("musicCoreShared instance pools", () => {
  it("keeps the Monochrome fallback API instances available", () => {
    expect(API_INSTANCE_POOL).toEqual([
      "https://hifi.geeked.wtf",
      "https://api.monochrome.tf",
      "https://tidal.kinoplus.online",
      "https://eu-central.monochrome.tf",
      "https://us-west.monochrome.tf",
      "https://monochrome-api.samidy.com",
      "https://katze.qqdl.site",
      "https://wolf.qqdl.site",
      "https://maus.qqdl.site",
      "https://vogel.qqdl.site",
      "https://hund.qqdl.site",
    ]);

    expect(API_FALLBACK_INSTANCE_VERSIONS["https://hifi.geeked.wtf"]).toBe("2.7");
    expect(API_FALLBACK_INSTANCE_VERSIONS["https://api.monochrome.tf"]).toBe("2.5");
    expect(API_FALLBACK_INSTANCE_VERSIONS["https://monochrome-api.samidy.com"]).toBe("2.3");
  });

  it("keeps the Monochrome fallback streaming instances available", () => {
    expect(STREAMING_INSTANCE_POOL).toEqual([
      "https://hifi.geeked.wtf",
      "https://hund.qqdl.site",
      "https://wolf.qqdl.site",
      "https://vogel.qqdl.site",
      "https://maus.qqdl.site",
      "https://katze.qqdl.site",
    ]);

    expect(STREAMING_FALLBACK_INSTANCE_VERSIONS["https://hifi.geeked.wtf"]).toBe("2.7");
    expect(STREAMING_FALLBACK_INSTANCE_VERSIONS["https://hund.qqdl.site"]).toBe("2.6");
  });

  it("keeps KNOBB's Qobuz-capable Monochrome-compatible instances available", () => {
    expect(QOBUZ_INSTANCE_POOL).toEqual([
      "https://qobuz.kennyy.com.br",
      "https://qdl-api.monochrome.tf",
      "https://mono.scavengerfurs.net",
    ]);
  });
});
