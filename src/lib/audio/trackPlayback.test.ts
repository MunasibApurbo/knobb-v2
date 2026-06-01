import { describe, expect, it } from "vitest";

import { filterPlayableTracks, getTrackPlaybackIssue, isTrackPlayable } from "@/lib/audio/trackPlayback";
import type { Track } from "@/types/music";

const baseTrack: Track = {
  id: "track-1",
  title: "Track",
  artist: "Artist",
  album: "Album",
  duration: 180,
  year: 2024,
  coverUrl: "/cover.jpg",
  canvasColor: "24 90% 60%",
};

describe("track playback helpers", () => {
  it("treats normal audio tracks as playable", () => {
    expect(isTrackPlayable(baseTrack)).toBe(true);
    expect(getTrackPlaybackIssue(baseTrack)).toBeNull();
  });

  it("flags only unavailable tracks", () => {
    expect(getTrackPlaybackIssue({ ...baseTrack, isUnavailable: true })).toBe("unavailable");
    expect(getTrackPlaybackIssue({ ...baseTrack, isVideo: true })).toBeNull();
    expect(getTrackPlaybackIssue({
      ...baseTrack,
      id: "ytm-123",
      source: "youtube-music",
      sourceId: "123",
      isUnavailable: true,
    })).toBe("unavailable");
  });

  it("allows resolvable TIDAL tracks to attempt fallback playback even when catalog flags say unavailable", () => {
    expect(getTrackPlaybackIssue({
      ...baseTrack,
      id: "tidal-123",
      source: "tidal",
      tidalId: 123,
      isUnavailable: true,
    })).toBeNull();

    expect(getTrackPlaybackIssue({
      ...baseTrack,
      id: "history-heart-attack",
      source: "tidal",
      sourceId: "123",
      isUnavailable: true,
    })).toBeNull();

    expect(getTrackPlaybackIssue({
      ...baseTrack,
      id: "123",
      isUnavailable: true,
    })).toBeNull();
  });

  it("filters only unavailable tracks from queues and recommendations", () => {
    const tracks = [
      baseTrack,
      { ...baseTrack, id: "track-2", isUnavailable: true },
      { ...baseTrack, id: "track-3", isVideo: true },
      { ...baseTrack, id: "tidal-123", source: "tidal" as const, tidalId: 123, isUnavailable: true },
    ];

    expect(filterPlayableTracks(tracks)).toEqual([
      baseTrack,
      { ...baseTrack, id: "track-3", isVideo: true },
      { ...baseTrack, id: "tidal-123", source: "tidal", tidalId: 123, isUnavailable: true },
    ]);
  });
});
