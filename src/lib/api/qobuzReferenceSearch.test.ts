import { beforeEach, describe, expect, it, vi } from "vitest";

import { searchQobuzReference } from "@/lib/api/qobuzReferenceSearch";

const qobuzReferenceMocks = vi.hoisted(() => ({
  searchQobuzTracks: vi.fn(),
  searchQobuzArtists: vi.fn(),
  searchQobuzAlbums: vi.fn(),
  searchQobuzPlaylists: vi.fn(),
  qobuzTrackToAppTrack: vi.fn((track) => ({
    id: `qobuz-${track.id}`,
    source: "qobuz",
    sourceId: String(track.id),
    title: track.title,
    artist: track.artists?.map((artist: { name: string }) => artist.name).join(", ") || track.artist?.name || "Unknown",
    album: track.album?.title || "Unknown Album",
    duration: track.duration,
    coverUrl: track.album?.cover || "/placeholder.svg",
    isUnavailable: Boolean(track.isUnavailable),
  })),
}));

vi.mock("@/lib/api/qobuzCatalogApi", () => ({
  qobuzTrackToAppTrack: qobuzReferenceMocks.qobuzTrackToAppTrack,
  searchQobuzAlbums: qobuzReferenceMocks.searchQobuzAlbums,
  searchQobuzArtists: qobuzReferenceMocks.searchQobuzArtists,
  searchQobuzPlaylists: qobuzReferenceMocks.searchQobuzPlaylists,
  searchQobuzTracks: qobuzReferenceMocks.searchQobuzTracks,
}));

function makeTrack({
  id,
  title,
  artistName,
  albumTitle = title,
}: {
  id: number;
  title: string;
  artistName: string;
  albumTitle?: string;
}) {
  return {
    id,
    title,
    duration: 180,
    artist: { id, name: artistName, picture: null },
    artists: [{ id, name: artistName, type: "MAIN" }],
    album: {
      id,
      title: albumTitle,
      cover: `/cover-${id}.jpg`,
      vibrantColor: null,
    },
    version: null,
    popularity: 0,
    explicit: false,
    audioQuality: "HIGH",
    replayGain: 0,
    peak: 1,
  };
}

describe("searchQobuzReference", () => {
  beforeEach(() => {
    qobuzReferenceMocks.searchQobuzTracks.mockReset();
    qobuzReferenceMocks.searchQobuzArtists.mockReset();
    qobuzReferenceMocks.searchQobuzAlbums.mockResolvedValue([]);
    qobuzReferenceMocks.searchQobuzPlaylists.mockResolvedValue([]);
    qobuzReferenceMocks.qobuzTrackToAppTrack.mockClear();

    qobuzReferenceMocks.searchQobuzTracks.mockResolvedValue([]);
    qobuzReferenceMocks.searchQobuzArtists.mockResolvedValue([]);
  });

  it("uses a close artist-name variant and filters noisy pseudo-profile matches", async () => {
    qobuzReferenceMocks.searchQobuzArtists.mockImplementation((query: string) => {
      if (query === "charli xcx") {
        return Promise.resolve([
          { id: 1, name: "Charli XCX", picture: "/charli.jpg", popularity: 100, url: "" },
        ]);
      }

      return Promise.resolve([
        {
          id: 2,
          name: "Charlie XCX Charlotte Aitchison Steve Mac Tor E. Hermansen Mikkel S. Eriksen",
          picture: null,
          popularity: 0,
          url: "",
        },
        { id: 3, name: "Charlie XCX Tribute", picture: null, popularity: 0, url: "" },
      ]);
    });

    const results = await searchQobuzReference("charlie xcx");

    expect(qobuzReferenceMocks.searchQobuzArtists).toHaveBeenCalledWith("charli xcx", 16);
    expect(results.artists.map((artist) => artist.name)).toEqual(["Charli XCX"]);
  });

  it("ranks real artist catalog tracks above title-only and karaoke-style matches", async () => {
    qobuzReferenceMocks.searchQobuzArtists.mockImplementation((query: string) => (
      query === "charli xcx"
        ? Promise.resolve([{ id: 1, name: "Charli XCX", picture: "/charli.jpg", popularity: 100, url: "" }])
        : Promise.resolve([])
    ));
    qobuzReferenceMocks.searchQobuzTracks.mockImplementation((query: string) => {
      if (query === "charli xcx") {
        return Promise.resolve([
          makeTrack({ id: 11, title: "360", artistName: "Charli XCX", albumTitle: "BRAT" }),
          makeTrack({ id: 12, title: "Von dutch", artistName: "Charli XCX", albumTitle: "BRAT" }),
        ]);
      }

      return Promise.resolve([
        makeTrack({ id: 21, title: "Charlie XCX", artistName: "Playboi Kevin" }),
        makeTrack({
          id: 22,
          title: "Guess (Originally Performed by Charlie XCX and Billie Eilish)",
          artistName: "Vox Freaks",
        }),
      ]);
    });

    const results = await searchQobuzReference("charlie xcx");

    expect(results.tracks.slice(0, 2).map((track) => track.artist)).toEqual(["Charli XCX", "Charli XCX"]);
    expect(results.tracks.at(-1)?.artist).toBe("Vox Freaks");
  });

  it("ranks albums by the matched artist above albums that only match the title", async () => {
    qobuzReferenceMocks.searchQobuzArtists.mockImplementation((query: string) => (
      query === "charli xcx"
        ? Promise.resolve([{ id: 1, name: "Charli XCX", picture: "/charli.jpg", popularity: 100, url: "" }])
        : Promise.resolve([])
    ));
    qobuzReferenceMocks.searchQobuzAlbums.mockResolvedValue([
      {
        id: 31,
        title: "Charlie XCX",
        cover: "/playboi.jpg",
        vibrantColor: null,
        artist: { id: 31, name: "Playboi Kevin" },
      },
      {
        id: 32,
        title: "BRAT",
        cover: "/brat.jpg",
        vibrantColor: null,
        artist: { id: 1, name: "Charli XCX" },
      },
      {
        id: 33,
        title: "CRASH",
        cover: "/crash.jpg",
        vibrantColor: null,
        artist: { id: 1, name: "Charli XCX" },
      },
    ]);

    const results = await searchQobuzReference("charlie xcx");

    expect(results.albums.slice(0, 2).map((album) => album.title)).toEqual(["BRAT", "CRASH"]);
  });
});
