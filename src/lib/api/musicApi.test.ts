import { beforeEach, describe, expect, it, vi } from "vitest";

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
  getQobuzTrackStreamUrl: vi.fn(async () => null),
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

const tidalDirectMocks = vi.hoisted(() => ({
  fetchOfficialTidalAlbum: vi.fn(async () => null),
  fetchOfficialTidalArtist: vi.fn(async () => null),
  fetchOfficialTidalPlaylist: vi.fn(async () => null),
  fetchOfficialTidalTrack: vi.fn(async () => null),
  fetchOfficialTidalVideo: vi.fn(async () => null),
}));

vi.mock("@/lib/api/musicCore", () => ({
  API_INSTANCE_POOL: [],
  STREAMING_INSTANCE_POOL: [],
  musicCore: musicCoreMocks,
}));

vi.mock("@/lib/api/tidalDirectApi", () => tidalDirectMocks);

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

describe("musicApi Monochrome catalog + Qobuz playback behavior", () => {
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
    musicCoreMocks.getQobuzTrackStreamUrl.mockReset();
    musicCoreMocks.getQobuzTrackStreamUrl.mockResolvedValue(null);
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
    tidalDirectMocks.fetchOfficialTidalAlbum.mockReset();
    tidalDirectMocks.fetchOfficialTidalAlbum.mockResolvedValue(null);
    tidalDirectMocks.fetchOfficialTidalArtist.mockReset();
    tidalDirectMocks.fetchOfficialTidalArtist.mockResolvedValue(null);
    tidalDirectMocks.fetchOfficialTidalPlaylist.mockReset();
    tidalDirectMocks.fetchOfficialTidalPlaylist.mockResolvedValue(null);
    tidalDirectMocks.fetchOfficialTidalTrack.mockReset();
    tidalDirectMocks.fetchOfficialTidalTrack.mockResolvedValue(null);
    tidalDirectMocks.fetchOfficialTidalVideo.mockReset();
    tidalDirectMocks.fetchOfficialTidalVideo.mockResolvedValue(null);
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

  it("returns the default Qobuz playback source when available", async () => {
    musicCoreMocks.getQobuzTrackStream.mockResolvedValue({
      url: "https://example.com/qobuz-lossless.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const source = await getPlaybackSource(456, "HIGH");

    expect(musicCoreMocks.getQobuzTrackStream).toHaveBeenCalledWith(456, "HIGH");
    expect(source).toEqual(expect.objectContaining({
      type: "direct",
      url: "https://example.com/qobuz-lossless.flac",
    }));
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

  it("keeps exact qobuz urls simple like the older playback flow", async () => {
    musicCoreMocks.getQobuzTrackStream.mockResolvedValue({
      url: "https://example.com/qobuz-hires.flac",
      quality: "MAX",
      audioQualityLabel: "FLAC 24-bit / 192 kHz",
      availableAudioQualityLabels: ["FLAC 24-bit / 192 kHz"],
    });

    const resolution = await getPlaybackSourceWithQuality(456, "MAX");

    expect(musicCoreMocks.getQobuzTrackStream).toHaveBeenCalledWith(456, "HI_RES_LOSSLESS");
    expect(resolution).toEqual({
      capability: "MAX",
      quality: "MAX",
      source: {
        audioQualityLabel: "FLAC 24-bit / 192 kHz",
        availableAudioQualityLabels: ["FLAC 24-bit / 192 kHz"],
        type: "direct",
        url: "https://example.com/qobuz-hires.flac",
      },
    });
  });

  it("can resolve an exact qobuz playback source directly", async () => {
    musicCoreMocks.getQobuzTrackStream.mockResolvedValue({
      url: "https://example.com/qobuz-recovery.flac",
      quality: "LOSSLESS",
      audioQualityLabel: "FLAC 16-bit / 44.1 kHz",
      availableAudioQualityLabels: ["FLAC 16-bit / 44.1 kHz"],
    });

    const resolution = await getPlaybackSourceWithQuality(456, "LOSSLESS");

    expect(musicCoreMocks.getQobuzTrackStream).toHaveBeenCalledWith(456, "LOSSLESS");
    expect(resolution?.source.url).toBe("https://example.com/qobuz-recovery.flac");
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

  it("rethrows the last audio resolution error when both qobuz and the direct catalog stream fail", async () => {
    musicCoreMocks.getQobuzTrackStreamUrl.mockRejectedValue(new Error("https://example.com authentication failed"));
    musicCoreMocks.getTrack.mockRejectedValue(new Error("direct catalog lookup failed"));

    await expect(getPlaybackSourceWithQuality(456, "HIGH")).rejects.toThrow("direct catalog lookup failed");
  });

  it("returns null when neither the direct TIDAL metadata nor the catalog metadata can find a track", async () => {
    const track = await getTrackInfo(162539696);

    expect(track).toBeNull();
  });
});
