import { beforeEach, describe, expect, it, vi } from "vitest";

const musicCoreMocks = vi.hoisted(() => ({
  getQobuzAlbumDetails: vi.fn(),
  getQobuzArtistDetails: vi.fn(),
  searchAlbums: vi.fn(),
  searchArtists: vi.fn(),
  searchPlaylists: vi.fn(),
  searchQobuzCatalog: vi.fn(),
  searchTracks: vi.fn(),
}));

vi.mock("@/lib/api/musicCore", () => ({
  musicCore: musicCoreMocks,
}));

import {
  getQobuzAlbumWithTracks,
  qobuzTrackToAppTrack,
  searchQobuzAlbums,
  searchQobuzArtists,
  searchQobuzPlaylists,
  searchQobuzTracks,
} from "@/lib/api/qobuzCatalogApi";

describe("qobuzCatalogApi artwork and album lookup", () => {
  beforeEach(() => {
    musicCoreMocks.getQobuzAlbumDetails.mockReset();
    musicCoreMocks.getQobuzArtistDetails.mockReset();
    musicCoreMocks.searchAlbums.mockReset();
    musicCoreMocks.searchArtists.mockReset();
    musicCoreMocks.searchPlaylists.mockReset();
    musicCoreMocks.searchQobuzCatalog.mockReset();
    musicCoreMocks.searchTracks.mockReset();
    musicCoreMocks.searchTracks.mockResolvedValue({ items: [] });
    musicCoreMocks.searchArtists.mockResolvedValue({ items: [] });
    musicCoreMocks.searchAlbums.mockResolvedValue({ items: [] });
    musicCoreMocks.searchPlaylists.mockResolvedValue({ items: [] });
  });

  it("uses the largest Qobuz artist profile image instead of the small picture field", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        artists: {
          items: [
            {
              id: 70899,
              name: "Taylor Swift",
              picture: "https://static.qobuz.com/images/artists/covers/small/artist.jpg",
              image: {
                small: "https://static.qobuz.com/images/artists/covers/small/artist.jpg",
                medium: "https://static.qobuz.com/images/artists/covers/medium/artist.jpg",
                large: "https://static.qobuz.com/images/artists/covers/large/artist.jpg",
              },
            },
          ],
        },
      },
    });

    const artists = await searchQobuzArtists("taylor swift", 1);

    expect(artists[0]?.picture).toBe(
      "/api/image-proxy?url=https%3A%2F%2Fstatic.qobuz.com%2Fimages%2Fartists%2Fcovers%2Flarge%2Fartist.jpg",
    );
  });

  it("uses square Qobuz playlist artwork for card art and rectangle artwork for wide metadata", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        playlists: {
          items: [
            {
              id: 7819601,
              name: "Taylor Swift: Essentials",
              images: ["https://static.qobuz.com/images/covers/example_50.jpg"],
              images150: ["https://static.qobuz.com/images/covers/example_150.jpg"],
              images300: ["https://static.qobuz.com/images/covers/example_300.jpg"],
              image_rectangle: ["https://static.qobuz.com/images/playlists/7819601_rectangle.jpg"],
              tracks_count: 87,
            },
          ],
        },
      },
    });

    const playlists = await searchQobuzPlaylists("taylor swift", 1);

    expect(playlists[0]?.squareImage).toBe(
      "/api/image-proxy?url=https%3A%2F%2Fstatic.qobuz.com%2Fimages%2Fcovers%2Fexample_300.jpg",
    );
    expect(playlists[0]?.image).toBe(
      "/api/image-proxy?url=https%3A%2F%2Fstatic.qobuz.com%2Fimages%2Fplaylists%2F7819601_rectangle.jpg",
    );
  });

  it("resolves a numeric Qobuz album route through the cached string album id before fetching tracks", async () => {
    musicCoreMocks.searchQobuzCatalog.mockResolvedValue({
      data: {
        albums: {
          items: [
            {
              id: "0886443927087",
              qobuz_id: 9140023,
              title: "Random Access Memories",
              artist: { id: 36819, name: "Daft Punk" },
              image: {
                large: "https://static.qobuz.com/images/covers/87/70/0886443927087_600.jpg",
              },
              tracks_count: 13,
            },
          ],
        },
      },
    });
    musicCoreMocks.getQobuzAlbumDetails.mockResolvedValue({
      data: {
        id: "0886443927087",
        qobuz_id: 9140023,
        title: "Random Access Memories",
        artist: { id: 36819, name: "Daft Punk" },
        image: {
          large: "https://static.qobuz.com/images/covers/87/70/0886443927087_600.jpg",
        },
        tracks: {
          items: [
            {
              id: 9140024,
              title: "Give Life Back to Music",
              duration: 275,
              performer: { id: 36819, name: "Daft Punk" },
              album: {
                id: "0886443927087",
                qobuz_id: 9140023,
                title: "Random Access Memories",
                image: {
                  large: "https://static.qobuz.com/images/covers/87/70/0886443927087_600.jpg",
                },
              },
            },
          ],
        },
      },
    });

    await searchQobuzAlbums("daft punk", 1);
    const result = await getQobuzAlbumWithTracks(9140023);

    expect(musicCoreMocks.getQobuzAlbumDetails).toHaveBeenCalledWith("0886443927087");
    expect(result.album?.title).toBe("Random Access Memories");
    expect(result.tracks).toHaveLength(1);
  });

  it("falls back to Monochrome search when Qobuz catalog search is unavailable", async () => {
    musicCoreMocks.searchQobuzCatalog.mockRejectedValue(new Error("Qobuz unavailable"));
    musicCoreMocks.searchArtists.mockResolvedValue({
      items: [
        {
          id: 5597142,
          name: "Bebe Rexha",
          picture: "https://resources.tidal.com/images/example.jpg",
          popularity: 100,
          url: "",
        },
      ],
    });
    musicCoreMocks.searchTracks.mockResolvedValue({
      items: [
        {
          id: 123,
          title: "I'm Good (Blue)",
          duration: 175,
          artist: { id: 5597142, name: "Bebe Rexha", picture: null },
          artists: [{ id: 5597142, name: "Bebe Rexha", type: "MAIN" }],
          album: {
            id: 456,
            title: "I'm Good (Blue)",
            cover: "cover-id",
            vibrantColor: null,
          },
          audioQuality: "LOSSLESS",
          replayGain: 0,
          peak: 1,
        },
      ],
    });

    const artists = await searchQobuzArtists("Bebe Rexha", 1);
    const tracks = await searchQobuzTracks("Bebe Rexha", 1);
    const appTrack = qobuzTrackToAppTrack(tracks[0]);

    expect(artists[0]?.name).toBe("Bebe Rexha");
    expect((artists[0] as { source?: string }).source).toBe("tidal");
    expect(tracks[0]?.source).toBe("tidal");
    expect(appTrack.id).toBe("tidal-123");
    expect(appTrack.source).toBe("tidal");
    expect(appTrack.tidalId).toBe(123);
  });
});
