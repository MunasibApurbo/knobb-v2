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
  getQobuzTrackStreamById: vi.fn(async () => null),
  getQobuzArtistDetails: vi.fn(async () => null),
  getQobuzPlaylistDetails: vi.fn(async () => null),
  getQobuzPlaylistTracks: vi.fn(async () => null),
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

describe("musicApi Qobuz catalog + HiFi playback behavior", () => {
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
    musicCoreMocks.getQobuzTrackStreamById.mockReset();
    musicCoreMocks.getQobuzTrackStreamById.mockResolvedValue(null);
    musicCoreMocks.getQobuzArtistDetails.mockReset();
    musicCoreMocks.getQobuzPlaylistDetails.mockReset();
    musicCoreMocks.getQobuzPlaylistTracks.mockReset();
    musicCoreMocks.getTrack.mockReset();
    musicCoreMocks.getTrackMetadata.mockReset();
    musicCoreMocks.getVideo.mockReset();
    musicCoreMocks.invalidateTrackStream.mockReset();
    musicCoreMocks.searchAlbums.mockReset();
    musicCoreMocks.searchArtists.mockReset();
    musicCoreMocks.searchPlaylists.mockReset();
    musicCoreMocks.searchTracks.mockReset();
    musicCoreMocks.searchVideos.mockReset();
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
    musicCoreMocks.getQobuzTrackStreamById.mockResolvedValue({
      url: "https://example.com/hifi-direct.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const source = await getPlaybackSource(456, "HIGH");

    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenCalledWith("456", "HIGH");
    expect(source).toEqual(expect.objectContaining({
      type: "direct",
      url: "https://example.com/hifi-direct.flac",
    }));
  });

  it("ignores a legacy Qobuz-first preference and uses the binimum HiFi API", async () => {
    safeStorageSetItem("tidal-playback-provider-default-v2", "true");
    safeStorageSetItem("tidal-playback-provider", "qobuz-first");
    musicCoreMocks.getQobuzTrackStreamById.mockResolvedValue({
      url: "https://example.com/hifi-direct.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const source = await getPlaybackSource(456, "HIGH");

    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenCalledWith("456", "HIGH");
    expect(source).toEqual(expect.objectContaining({
      type: "direct",
      url: "https://example.com/hifi-direct.flac",
    }));
  });

  it("returns resolved quality from the binimum HiFi API", async () => {
    safeStorageSetItem("tidal-playback-provider", "hifi-first");
    musicCoreMocks.getQobuzTrackStreamById.mockResolvedValue({
      url: "https://example.com/hifi-direct.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const resolution = await getPlaybackSourceWithQuality(456, "LOSSLESS");

    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenCalledWith("456", "LOSSLESS");
    expect(resolution).toEqual({
      capability: "LOSSLESS",
      quality: "LOSSLESS",
      source: {
        availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
        audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
        type: "direct",
        url: "https://example.com/hifi-direct.flac",
      },
    });
  });

  it("falls back to the configured Qobuz stream when the HiFi stream resolver fails", async () => {
    musicCoreMocks.getQobuzTrackStreamById
      .mockRejectedValueOnce(new Error("Lossless stream failed"))
      .mockResolvedValueOnce({
        url: "https://example.com/qobuz-high.mp3",
        quality: "HIGH",
        audioQualityLabel: "MP3 320kbps",
        availableAudioQualityLabels: ["MP3 320kbps"],
      });

    const resolution = await getPlaybackSourceWithQuality(456, "AUTO");

    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenNthCalledWith(1, "456", "LOSSLESS");
    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenNthCalledWith(2, "456", "HIGH");
    expect(resolution).toEqual({
      capability: "HIGH",
      quality: "HIGH",
      source: {
        availableAudioQualityLabels: ["MP3 320kbps"],
        audioQualityLabel: "MP3 320kbps",
        type: "direct",
        url: "https://example.com/qobuz-high.mp3",
      },
    });
  });

  it("uses the Qobuz catalog for track search", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        tracks: {
          items: [
            {
              id: 456,
              title: "Catalog Song",
              duration: 245,
              isrc: "QOBUZ123",
              maximum_bit_depth: 16,
              artist: { id: 123, name: "Catalog Artist" },
              album: {
                id: 789,
                title: "Catalog Album",
                cover: "album-cover-id",
              },
            },
          ],
        },
      },
    });

    const tracks = await searchTracks("catalog song", 10);

    expect(musicCoreMocks.searchQobuzCatalog).toHaveBeenCalledWith("catalog song");
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: 456,
      title: "Catalog Song",
      artist: { id: 123, name: "Catalog Artist" },
      album: { id: 789, title: "Catalog Album" },
    });
  });

  it("returns actual catalog albums from the Qobuz search path", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        albums: {
          items: [
            {
              id: 330950164,
              title: "Golaper Naam",
              cover: "https://example.com/images/golaper-naam-cover-id.jpg",
              released_at: 1742256000,
              tracks_count: 10,
              product_type: "ALBUM",
              artist: { id: 395087, name: "Meghdol" },
            },
          ],
        },
      },
    });

    const albums = await searchAlbums("meghdol", 10);

    expect(musicCoreMocks.searchQobuzCatalog).toHaveBeenCalledWith("meghdol");
    expect(albums).toEqual([
      expect.objectContaining({
        id: 330950164,
        title: "Golaper Naam",
        cover: expect.stringContaining("golaper-naam-cover-id"),
        releaseDate: "2025-03-18",
      }),
    ]);
  });

  it("keeps artist album shelves populated from the Qobuz artist page", async () => {
    musicCoreMocks.getQobuzArtistDetails.mockResolvedValue({
      data: {
        id: 55,
        name: "Selena Gomez",
        releases: [
          {
            type: "album",
            items: [
              {
                id: 101,
                title: "Rare",
                cover: "https://example.com/images/rare-cover-id.jpg",
                tracks_count: 13,
                product_type: "ALBUM",
                artist: { id: 55, name: "Selena Gomez" },
              },
            ],
          },
          {
            type: "single",
            items: [
              {
                id: 202,
                title: "Bad Liar",
                cover: "https://example.com/images/bad-liar-cover-id.jpg",
                tracks_count: 1,
                product_type: "SINGLE",
                artist: { id: 55, name: "Selena Gomez" },
              },
            ],
          },
        ],
      },
    });

    const albums = await getArtistAlbums(55);

    expect(musicCoreMocks.getQobuzArtistDetails).toHaveBeenCalledWith(55);
    expect(albums).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 101,
          title: "Rare",
          cover: expect.stringContaining("rare-cover-id"),
        }),
        expect.objectContaining({
          id: 202,
          title: "Bad Liar",
          cover: expect.stringContaining("bad-liar-cover-id"),
        }),
      ]),
    );
  });

  it("keeps exact binimum HiFi API urls simple like the older playback flow", async () => {
    musicCoreMocks.getQobuzTrackStreamById.mockResolvedValue({
      url: "https://example.com/hifi-hires.flac",
      quality: "HI_RES_LOSSLESS",
      audioQualityLabel: "FLAC 24-bit / 96 kHz",
      availableAudioQualityLabels: ["FLAC 24-bit / 96 kHz"],
    });

    const resolution = await getPlaybackSourceWithQuality(456, "MAX");

    expect(musicCoreMocks.getQobuzTrackStreamById).toHaveBeenCalledWith("456", "HI_RES_LOSSLESS");
    expect(resolution).toEqual({
      capability: "MAX",
      quality: "MAX",
      source: {
        availableAudioQualityLabels: ["FLAC 24-bit / 96 kHz"],
        audioQualityLabel: "FLAC 24-bit / 96 kHz",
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
    musicCoreMocks.getQobuzTrackStreamById.mockRejectedValue(new Error("direct catalog lookup failed"));

    await expect(getPlaybackSourceWithQuality(456, "HIGH")).rejects.toThrow("direct catalog lookup failed");
  });

  it("returns null when Qobuz catalog cannot find a track", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        tracks: { items: [] },
      },
    });

    const track = await getTrackInfo(162539696);

    expect(track).toBeNull();
  });
});
