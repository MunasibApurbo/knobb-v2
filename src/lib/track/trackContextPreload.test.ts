import { beforeEach, describe, expect, it, vi } from "vitest";

import { getPreloadedAlbumSnapshot, preloadTrackContext, resetTrackContextPreloadForTests } from "@/lib/track/trackContextPreload";
import type { Track } from "@/types/music";

const {
  filterAudioTracksMock,
  getAlbumWithTracksMock,
  getTidalImageUrlMock,
  hexToHslMock,
  preloadLyricsForTrackMock,
  preloadRouteModuleMock,
  tidalTrackToAppTrackMock,
} = vi.hoisted(() => ({
  filterAudioTracksMock: vi.fn((tracks) => tracks),
  getAlbumWithTracksMock: vi.fn(),
  getTidalImageUrlMock: vi.fn(() => "/resolved-cover.jpg"),
  hexToHslMock: vi.fn(() => "220 70% 55%"),
  preloadLyricsForTrackMock: vi.fn(),
  preloadRouteModuleMock: vi.fn(),
  tidalTrackToAppTrackMock: vi.fn((track) => track),
}));

vi.mock("@/lib/api/musicApi", () => ({
  filterAudioTracks: filterAudioTracksMock,
  getAlbumWithTracks: getAlbumWithTracksMock,
  getTidalImageUrl: getTidalImageUrlMock,
  hexToHsl: hexToHslMock,
  tidalTrackToAppTrack: tidalTrackToAppTrackMock,
}));

vi.mock("@/lib/navigation/routePreload", () => ({
  preloadRouteModule: preloadRouteModuleMock,
}));

vi.mock("@/lib/utils/lyricsPanelData", () => ({
  preloadLyricsForTrack: preloadLyricsForTrackMock,
}));

function createTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: "track-1",
    source: "qobuz",
    title: "Getting Older",
    artist: "Billie Eilish",
    artistId: 33,
    album: "Happier Than Ever",
    albumId: 123,
    duration: 244,
    year: 2021,
    coverUrl: "/cover.jpg",
    canvasColor: "12 52% 43%",
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("trackContextPreload", () => {
  beforeEach(() => {
    resetTrackContextPreloadForTests();
    filterAudioTracksMock.mockClear();
    getAlbumWithTracksMock.mockReset();
    getTidalImageUrlMock.mockClear();
    hexToHslMock.mockClear();
    preloadLyricsForTrackMock.mockClear();
    preloadRouteModuleMock.mockClear();
    tidalTrackToAppTrackMock.mockClear();
  });

  it("seeds an optimistic album snapshot before the album request finishes", async () => {
    const track = createTrack();
    const deferred = createDeferred<{
      album: null;
      tracks: Track[];
    }>();

    getAlbumWithTracksMock.mockReturnValue(deferred.promise);

    preloadTrackContext(track);

    expect(preloadLyricsForTrackMock).toHaveBeenCalledWith(track);
    expect(preloadRouteModuleMock).toHaveBeenCalled();
    expect(getPreloadedAlbumSnapshot(undefined, 123)).toEqual({
      albumId: 123,
      path: "/album/qobuz-123",
      albumInfo: {
        id: 123,
        title: "Happier Than Ever",
        artist: "Billie Eilish",
        artistId: 33,
        coverUrl: "/cover.jpg",
        year: 2021,
        canvasColor: "12 52% 43%",
      },
      tracks: [track],
    });

    deferred.resolve({
      album: null,
      tracks: [track, createTrack({ id: "track-2", title: "I Didn't Change My Number" })],
    });

    await deferred.promise;
    await Promise.resolve();

    expect(getPreloadedAlbumSnapshot(undefined, 123)?.tracks).toHaveLength(2);
  });
});
