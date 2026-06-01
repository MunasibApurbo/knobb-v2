import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeStorageRemoveItem, safeStorageSetItem } from "@/lib/utils/safeStorage";

const musicCoreMocks = vi.hoisted(() => ({
  clearCaches: vi.fn(),
  getLatencySnapshot: vi.fn(() => []),
  getAlbum: vi.fn(),
  getArtist: vi.fn(),
  getArtistBiography: vi.fn(),
  getArtistMetadata: vi.fn(),
  getArtistTopTracks: vi.fn(),
  getQobuzAlbumDetails: vi.fn(),
  getQobuzTrackStream: vi.fn(async () => null),
  getTrack: vi.fn(),
  getTrackMetadata: vi.fn(),
  getVideo: vi.fn(),
  invalidateTrackStream: vi.fn(),
  searchAlbums: vi.fn(),
  searchArtists: vi.fn(),
  searchPlaylists: vi.fn(),
  searchTracks: vi.fn(),
  searchVideos: vi.fn(),
  searchQobuzCatalog: vi.fn(),
}));

vi.mock("@/lib/api/musicCore", () => ({
  API_INSTANCE_POOL: [],
  STREAMING_INSTANCE_POOL: [],
  musicCore: musicCoreMocks,
}));

import {
  clearMusicApiCache,
  getArtistAlbums,
  getPlaybackSource,
  getPlaybackSourceWithQuality,
  searchAlbums,
  getTrackInfo,
  getVideoPlaybackSource,
  invalidateTrackStreamCache,
  searchTracks,
} from "@/lib/api/musicApi";

describe("musicApi Monochrome catalog + binimum HiFi playback behavior", () => {
  beforeEach(() => {
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:mock"),
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
      writable: true,
    });

    musicCoreMocks.clearCaches.mockReset();
    musicCoreMocks.getLatencySnapshot.mockReset();
    musicCoreMocks.getLatencySnapshot.mockReturnValue([]);
    musicCoreMocks.getAlbum.mockReset();
    musicCoreMocks.getAlbum.mockResolvedValue({ album: null, tracks: [] });
    musicCoreMocks.getArtist.mockReset();
    musicCoreMocks.getArtist.mockResolvedValue(null);
    musicCoreMocks.getArtistBiography.mockReset();
    musicCoreMocks.getArtistBiography.mockResolvedValue(null);
    musicCoreMocks.getArtistMetadata.mockReset();
    musicCoreMocks.getArtistMetadata.mockResolvedValue(null);
    musicCoreMocks.getArtistTopTracks.mockReset();
    musicCoreMocks.getArtistTopTracks.mockResolvedValue([]);
    musicCoreMocks.getQobuzAlbumDetails.mockReset();
    musicCoreMocks.getQobuzTrackStream.mockReset();
    musicCoreMocks.getQobuzTrackStream.mockResolvedValue(null);
    musicCoreMocks.getTrack.mockReset();
    musicCoreMocks.getTrack.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/fallback.m3u8" })),
        manifestMimeType: "application/vnd.apple.mpegurl",
      },
      originalTrackUrl: "https://example.com/fallback.flac",
      track: {
        audioQuality: "LOSSLESS",
      },
    });
    musicCoreMocks.getTrackMetadata.mockReset();
    musicCoreMocks.getTrackMetadata.mockResolvedValue(null);
    musicCoreMocks.getVideo.mockReset();
    musicCoreMocks.invalidateTrackStream.mockReset();
    musicCoreMocks.searchAlbums.mockReset();
    musicCoreMocks.searchAlbums.mockResolvedValue({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
    musicCoreMocks.searchArtists.mockReset();
    musicCoreMocks.searchArtists.mockResolvedValue({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
    musicCoreMocks.searchPlaylists.mockReset();
    musicCoreMocks.searchPlaylists.mockResolvedValue({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
    musicCoreMocks.searchTracks.mockReset();
    musicCoreMocks.searchTracks.mockResolvedValue({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
    musicCoreMocks.searchVideos.mockReset();
    musicCoreMocks.searchVideos.mockResolvedValue({ items: [], limit: 0, offset: 0, totalNumberOfItems: 0 });
    musicCoreMocks.searchQobuzCatalog.mockReset();
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        albums: { items: [] },
        artists: { items: [] },
        tracks: { items: [] },
      },
    });
    safeStorageRemoveItem("tidal-playback-provider-default-v2");
    safeStorageRemoveItem("tidal-playback-provider");
    clearMusicApiCache();
  });

  it("decodes single-url video manifests using the outer manifest mime type", async () => {
    musicCoreMocks.getVideo.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/video/master" })),
        manifestMimeType: "application/vnd.apple.mpegurl",
      },
    });

    const source = await getVideoPlaybackSource(123);

    expect(source).toEqual({
      type: "hls",
      url: "https://example.com/video/master",
    });
  });

  it("returns the default HiFi playback source when available", async () => {
    musicCoreMocks.getTrack.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/hifi-direct.flac" })),
        manifestMimeType: "audio/flac",
      },
      originalTrackUrl: "https://example.com/hifi-direct.flac",
      track: {
        audioQuality: "LOSSLESS",
      },
    });

    const source = await getPlaybackSource(456, "HIGH");

    expect(musicCoreMocks.getTrack).toHaveBeenCalledWith(456, "HIGH");
    expect(musicCoreMocks.getQobuzTrackStream).not.toHaveBeenCalled();
    expect(source).toEqual(expect.objectContaining({
      type: "direct",
      url: "https://example.com/hifi-direct.flac",
    }));
  });

  it("ignores a legacy Qobuz-first preference and uses the binimum HiFi API", async () => {
    safeStorageSetItem("tidal-playback-provider-default-v2", "true");
    safeStorageSetItem("tidal-playback-provider", "qobuz-first");
    musicCoreMocks.getTrack.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/hifi-direct.flac" })),
        manifestMimeType: "audio/flac",
      },
      originalTrackUrl: "https://example.com/hifi-direct.flac",
      track: {
        audioQuality: "LOSSLESS",
      },
    });

    const source = await getPlaybackSource(456, "HIGH");

    expect(musicCoreMocks.getTrack).toHaveBeenCalledWith(456, "HIGH");
    expect(musicCoreMocks.getQobuzTrackStream).not.toHaveBeenCalled();
    expect(source).toEqual(expect.objectContaining({
      type: "direct",
      url: "https://example.com/hifi-direct.flac",
    }));
  });

  it("returns resolved quality from the binimum HiFi API", async () => {
    safeStorageSetItem("tidal-playback-provider", "hifi-first");
    musicCoreMocks.getTrack.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/hifi-direct.flac" })),
        manifestMimeType: "audio/flac",
      },
      originalTrackUrl: "https://example.com/hifi-direct.flac",
      track: {
        audioQuality: "LOSSLESS",
      },
    });

    const resolution = await getPlaybackSourceWithQuality(456, "LOSSLESS");

    expect(musicCoreMocks.getTrack).toHaveBeenCalledWith(456, "LOSSLESS");
    expect(musicCoreMocks.getQobuzTrackStream).not.toHaveBeenCalled();
    expect(resolution).toEqual({
      capability: "LOSSLESS",
      quality: "LOSSLESS",
      source: {
        type: "direct",
        url: "https://example.com/hifi-direct.flac",
      },
    });
  });

  it("falls back to the configured Qobuz stream when the HiFi stream resolver fails", async () => {
    musicCoreMocks.getTrack.mockRejectedValue(new Error("All available TIDAL streaming instances failed"));
    musicCoreMocks.getQobuzTrackStream.mockResolvedValue({
      url: "https://example.com/qobuz.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const resolution = await getPlaybackSourceWithQuality(456, "LOSSLESS");

    expect(musicCoreMocks.getTrack).toHaveBeenCalledWith(456, "LOSSLESS");
    expect(musicCoreMocks.getQobuzTrackStream).toHaveBeenCalledWith(456, "LOSSLESS");
    expect(resolution).toEqual({
      capability: "LOSSLESS",
      quality: "LOSSLESS",
      source: {
        availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
        audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
        type: "direct",
        url: "https://example.com/qobuz.flac",
      },
    });
  });

  it("uses the Monochrome/TIDAL catalog for track search", async () => {
    musicCoreMocks.searchTracks.mockResolvedValue({
      items: [
        {
          id: 456,
          title: "Catalog Song",
          duration: 245,
          isrc: "TIDAL123",
          audioQuality: "LOSSLESS",
          artist: { id: 123, name: "Catalog Artist", picture: "artist-picture-id" },
          artists: [{ id: 123, name: "Catalog Artist", picture: "artist-picture-id", type: "MAIN" }],
          album: {
            id: 789,
            title: "Catalog Album",
            cover: "album-cover-id",
            numberOfTracks: 1,
            artist: { id: 123, name: "Catalog Artist" },
          },
        },
      ],
      limit: 10,
      offset: 0,
      totalNumberOfItems: 1,
    });

    const tracks = await searchTracks("catalog song", 10);

    expect(musicCoreMocks.searchTracks).toHaveBeenCalledWith("catalog song", 10);
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: 456,
      title: "Catalog Song",
      artist: { id: 123, name: "Catalog Artist" },
      album: { id: 789, title: "Catalog Album", cover: "album-cover-id" },
      audioQuality: "LOSSLESS",
    });
  });

  it("returns actual catalog albums from the Monochrome/TIDAL search path", async () => {
    musicCoreMocks.searchAlbums.mockResolvedValue({
      items: [
        {
          id: 330950164,
          title: "Golaper Naam",
          cover: "golaper-naam-cover-id",
          releaseDate: "2025-03-18",
          numberOfTracks: 10,
          type: "ALBUM",
          artist: { id: 395087, name: "Meghdol" },
        },
      ],
      limit: 10,
      offset: 0,
      totalNumberOfItems: 1,
    });

    const albums = await searchAlbums("meghdol", 10);

    expect(musicCoreMocks.searchAlbums).toHaveBeenCalledWith("meghdol", 10);
    expect(albums).toEqual([
      expect.objectContaining({
        id: 330950164,
        title: "Golaper Naam",
        cover: "golaper-naam-cover-id",
        releaseDate: "2025-03-18",
      }),
    ]);
  });

  it("keeps artist album shelves populated from the Monochrome/TIDAL artist page", async () => {
    musicCoreMocks.getArtist.mockResolvedValue({
      id: 55,
      name: "Selena Gomez",
      picture: "selena-picture-id",
      albums: [
        {
          id: 101,
          title: "Rare",
          cover: "rare-cover-id",
          numberOfTracks: 13,
          type: "ALBUM",
          artist: { id: 55, name: "Selena Gomez" },
        },
      ],
      eps: [
        {
          id: 202,
          title: "Bad Liar",
          cover: "bad-liar-cover-id",
          numberOfTracks: 1,
          type: "SINGLE",
          artist: { id: 55, name: "Selena Gomez" },
        },
      ],
      tracks: [],
      videos: [],
    });

    const albums = await getArtistAlbums(55);

    expect(musicCoreMocks.getArtist).toHaveBeenCalledWith(55);
    expect(albums).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 101,
          title: "Rare",
          cover: "rare-cover-id",
        }),
        expect.objectContaining({
          id: 202,
          title: "Bad Liar",
          cover: "bad-liar-cover-id",
        }),
      ]),
    );
  });

  it("keeps exact binimum HiFi API urls simple like the older playback flow", async () => {
    musicCoreMocks.getTrack.mockResolvedValue({
      info: {
        manifest: btoa(JSON.stringify({ url: "https://example.com/hifi-hires.flac" })),
        manifestMimeType: "audio/flac",
      },
      originalTrackUrl: "https://example.com/hifi-hires.flac",
      track: {
        audioQuality: "HI_RES_LOSSLESS",
      },
    });

    const resolution = await getPlaybackSourceWithQuality(456, "MAX");

    expect(musicCoreMocks.getTrack).toHaveBeenCalledWith(456, "HI_RES_LOSSLESS");
    expect(musicCoreMocks.getQobuzTrackStream).not.toHaveBeenCalled();
    expect(resolution).toEqual({
      capability: "MAX",
      quality: "MAX",
      source: {
        type: "direct",
        url: "https://example.com/hifi-hires.flac",
      },
    });
  });

  it("invalidates cached video playback sources on forced refresh", async () => {
    musicCoreMocks.getVideo
      .mockResolvedValueOnce({
        info: {
          manifest: btoa(JSON.stringify({ url: "https://example.com/video/first.m3u8" })),
          manifestMimeType: "application/vnd.apple.mpegurl",
        },
      })
      .mockResolvedValueOnce({
        info: {
          manifest: btoa(JSON.stringify({ url: "https://example.com/video/second.m3u8" })),
          manifestMimeType: "application/vnd.apple.mpegurl",
        },
      });

    const firstSource = await getVideoPlaybackSource(789);
    invalidateTrackStreamCache(789);
    const refreshedSource = await getVideoPlaybackSource(789);

    expect(firstSource).toEqual({
      type: "hls",
      url: "https://example.com/video/first.m3u8",
    });
    expect(musicCoreMocks.invalidateTrackStream).toHaveBeenCalledWith(789);
    expect(musicCoreMocks.getVideo).toHaveBeenCalledTimes(2);
    expect(refreshedSource).toEqual({
      type: "hls",
      url: "https://example.com/video/second.m3u8",
    });
  });

  it("rethrows the last binimum HiFi API resolution error", async () => {
    musicCoreMocks.getTrack.mockRejectedValue(new Error("direct catalog lookup failed"));

    await expect(getPlaybackSourceWithQuality(456, "HIGH")).rejects.toThrow("direct catalog lookup failed");
  });

  it("returns null when neither the direct TIDAL metadata nor the catalog metadata can find a track", async () => {
    const track = await getTrackInfo(162539696);

    expect(track).toBeNull();
  });
});
