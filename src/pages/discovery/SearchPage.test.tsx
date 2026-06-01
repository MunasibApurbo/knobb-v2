import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { Track } from "@/types/music";
import SearchPage from "@/pages/discovery/SearchPage";

const searchPageMocks = vi.hoisted(() => {
  type SettingsState = {
    librarySource: "qobuz" | "youtube-music";
  };

  const listeners = new Set<() => void>();
  let settingsState: SettingsState = {
    librarySource: "qobuz",
  };

  const emit = () => {
    listeners.forEach((listener) => listener());
  };

  const qobuzTrack: Track = {
    id: "qobuz-track-1",
    sourceId: "123456",
    title: "Qobuz Song",
    artist: "Qobuz Artist",
    album: "Qobuz Album",
    albumId: "qobuz-album-slug",
    duration: 205,
    year: 2025,
    coverUrl: "/qobuz-song.jpg",
    canvasColor: "28 74% 48%",
    source: "qobuz",
  };

  const youtubeTrack: Track = {
    id: "ytm-track-1",
    sourceId: "ytm-track-1",
    title: "YT Song",
    artist: "YT Artist",
    album: "YT Album",
    duration: 190,
    year: 2024,
    coverUrl: "/yt-song.jpg",
    canvasColor: "160 70% 45%",
    source: "youtube-music",
  };

  const createYoutubeResults = () => ({
    topResult: null,
    rankedResults: [],
    tracks: [youtubeTrack],
    videos: [],
    artists: [],
    albums: [],
    playlists: [],
  });

  const createQobuzResults = () => ({
    topResult: null,
    rankedResults: [],
    tracks: [qobuzTrack],
    videos: [],
    artists: [{
      id: "qobuz-artist-1",
      name: "Qobuz Artist",
      imageUrl: "/qobuz-artist.jpg",
      source: "qobuz" as const,
    }],
    albums: [{
      id: "qobuz-album-slug",
      title: "Qobuz Album",
      artist: "Qobuz Artist",
      coverUrl: "/qobuz-album.jpg",
      releaseDate: "2025-01-01",
      source: "qobuz" as const,
    }],
    playlists: [],
  });

  return {
    player: {
      currentTrack: null as Track | null,
      isPlaying: false,
      play: vi.fn(),
      togglePlay: vi.fn(),
      warmTrackPlayback: vi.fn(),
      playArtist: vi.fn(),
    },
    favoriteArtists: {
      isFavorite: vi.fn(() => false),
      toggleFavorite: vi.fn(async () => true),
    },
    auth: {
      user: null,
    },
    qobuzSearch: vi.fn(async () => createQobuzResults()),
    youtubeSearch: vi.fn(async () => createYoutubeResults()),
    createQobuzResults,
    createYoutubeResults,
    settingsStore: {
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getSnapshot() {
        return settingsState;
      },
      setLibrarySource(source: "qobuz" | "youtube-music") {
        if (settingsState.librarySource === source) return;
        settingsState = { librarySource: source };
        emit();
      },
      reset() {
        settingsState = { librarySource: "qobuz" };
        listeners.clear();
      },
    },
  };
});

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => searchPageMocks.player,
}));

vi.mock("@/contexts/FavoriteArtistsContext", () => ({
  useFavoriteArtists: () => searchPageMocks.favoriteArtists,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => searchPageMocks.auth,
}));

vi.mock("@/contexts/SettingsContext", async () => {
  const React = await import("react");

  return {
    useSettings: () => {
      const snapshot = React.useSyncExternalStore(
        searchPageMocks.settingsStore.subscribe,
        searchPageMocks.settingsStore.getSnapshot,
        searchPageMocks.settingsStore.getSnapshot,
      );

      return {
        ...snapshot,
        setLibrarySource: searchPageMocks.settingsStore.setLibrarySource,
      };
    },
  };
});

vi.mock("@/hooks/media/useResolvedArtistImage", () => ({
  useResolvedArtistImage: (_artistId: number | undefined, imageUrl?: string) => imageUrl,
}));

vi.mock("@/lib/api/youtubeMusicApi", () => ({
  searchYoutubeMusicReference: (...args: unknown[]) => searchPageMocks.youtubeSearch(...args),
}));

vi.mock("@/lib/api/qobuzReferenceSearch", () => ({
  searchQobuzReference: (...args: unknown[]) => searchPageMocks.qobuzSearch(...args),
}));

vi.mock("@/lib/api/musicApi", () => ({
  warmArtistPageData: vi.fn(),
}));

vi.mock("@/lib/playlist/playlistDrag", () => ({
  startPlaylistDrag: vi.fn(),
}));

vi.mock("@/lib/track/trackIdentity", () => ({
  isSameTrack: vi.fn(() => false),
}));

vi.mock("@/lib/ui/mediaNavigation", () => ({
  buildAlbumPath: vi.fn(() => "/album/test"),
  buildArtistPath: vi.fn((_artistId: number | string, artistName: string, source?: string) => (
    source === "qobuz" ? `/search?q=${encodeURIComponent(artistName)}` : "/artist/test"
  )),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

vi.mock("@/components/detail/TrackListRow", () => ({
  TrackListRow: ({ track, onPlay }: { track: Track; onPlay?: () => void }) => (
    <button type="button" onClick={onPlay}>
      {track.title}
    </button>
  ),
}));

vi.mock("@/components/context-menu/AlbumContextMenu", () => ({
  AlbumContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/context-menu/ArtistContextMenu", () => ({
  ArtistContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/context-menu/PlaylistContextMenu", () => ({
  PlaylistContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/context-menu/TrackContextMenu", () => ({
  TrackContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/artist/ArtistsLink", () => ({
  ArtistsLink: ({ name }: { name: string }) => <span>{name}</span>,
}));

vi.mock("@/components/playlist/PlaylistLink", () => ({
  PlaylistLink: ({ title }: { title: string }) => <span>{title}</span>,
}));

function renderSearchPage(initialEntry = "/search?q=girl") {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={[initialEntry]}
    >
      <Routes>
        <Route path="/search" element={<SearchPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("SearchPage", () => {
  beforeEach(() => {
    searchPageMocks.settingsStore.reset();
    searchPageMocks.player.play.mockReset();
    searchPageMocks.player.togglePlay.mockReset();
    searchPageMocks.player.warmTrackPlayback.mockReset();
    searchPageMocks.player.playArtist.mockReset();
    searchPageMocks.favoriteArtists.isFavorite.mockClear();
    searchPageMocks.favoriteArtists.toggleFavorite.mockClear();
    searchPageMocks.qobuzSearch.mockReset();
    searchPageMocks.youtubeSearch.mockReset();
    searchPageMocks.qobuzSearch.mockImplementation(async () => searchPageMocks.createQobuzResults());
    searchPageMocks.youtubeSearch.mockImplementation(async () => searchPageMocks.createYoutubeResults());
  });

  it("renders YouTube Music search results when the source toggle is active", async () => {
    renderSearchPage("/search?q=girl");

    fireEvent.click(screen.getByRole("tab", { name: "YT Music" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "YT Song" })).toBeInTheDocument();
    });
  });

  it("renders Qobuz tracks and album cover results when the Qobuz source is active", async () => {
    renderSearchPage("/search?q=meghdol");

    fireEvent.click(screen.getByRole("tab", { name: "Qobuz" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Qobuz Song" })).toBeInTheDocument();
    });

    expect(screen.getByRole("img", { name: "Qobuz Album" })).toHaveAttribute("src", "/qobuz-album.jpg");
  });

  it("falls back to search when opening a Qobuz artist result", async () => {
    const { buildArtistPath } = await import("@/lib/ui/mediaNavigation");

    renderSearchPage("/search?q=meghdol");

    fireEvent.click(screen.getByRole("tab", { name: "Qobuz" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Open artist profile for Qobuz Artist" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Open artist profile for Qobuz Artist" }));

    expect(buildArtistPath).toHaveBeenCalledWith("qobuz-artist-1", "Qobuz Artist", "qobuz");
  });

  it("falls back to the YouTube Music empty state when the proxy request fails", async () => {
    searchPageMocks.youtubeSearch.mockRejectedValue(
      new Error("YouTube Music proxy is unavailable on this deployment: /api/youtube-music returned the app shell instead of JSON (HTTP 404)"),
    );

    renderSearchPage("/search?q=benche thakar gaan");

    fireEvent.click(screen.getByRole("tab", { name: "YT Music" }));

    await waitFor(() => {
      expect(screen.getByText("No playable songs or music videos found.")).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/returned the app shell instead of json/i),
    ).not.toBeInTheDocument();
  });

  it("renders the top Qobuz artist result as an accessible profile row", async () => {
    renderSearchPage("/search?q=girl");

    await waitFor(() => {
      expect(screen.getAllByText("Qobuz Artist").length).toBeGreaterThan(0);
    });

    expect(screen.getByRole("button", { name: "Open artist profile for Qobuz Artist" })).toBeInTheDocument();
  });
});

describe("SearchPage source tabs", () => {
  beforeEach(() => {
    searchPageMocks.settingsStore.reset();
    searchPageMocks.player.currentTrack = null;
    searchPageMocks.player.isPlaying = false;
    searchPageMocks.player.play.mockReset();
    searchPageMocks.player.togglePlay.mockReset();
    searchPageMocks.player.warmTrackPlayback.mockReset();
    searchPageMocks.player.playArtist.mockReset();
    searchPageMocks.favoriteArtists.isFavorite.mockClear();
    searchPageMocks.favoriteArtists.toggleFavorite.mockClear();
    searchPageMocks.qobuzSearch.mockReset();
    searchPageMocks.qobuzSearch.mockImplementation(async () => searchPageMocks.createQobuzResults());
    searchPageMocks.youtubeSearch.mockReset();
    searchPageMocks.youtubeSearch.mockImplementation(async () => searchPageMocks.createYoutubeResults());
  });

  it("restores the last Qobuz result tab after toggling to YouTube Music and back", async () => {
    renderSearchPage();

    await waitFor(() => {
      expect(screen.getAllByText("Qobuz Artist").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "Profiles" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Qobuz Song" })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "YT Music" }));

    await waitFor(() => {
      expect(screen.getByText("YT Song")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Qobuz" }));

    await waitFor(() => {
      expect(screen.getAllByText("Qobuz Artist").length).toBeGreaterThan(0);
    });

    expect(screen.queryByRole("button", { name: "Qobuz Song" })).not.toBeInTheDocument();
  });

  it("switches the visible source immediately when YT Music is selected", async () => {
    searchPageMocks.youtubeSearch.mockImplementation(() => new Promise(() => {}));

    renderSearchPage();

    await waitFor(() => {
      expect(screen.getAllByText("Qobuz Artist").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("tab", { name: "YT Music" }));

    expect(screen.getByRole("tab", { name: "YT Music" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Searching...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Music Videos" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Top Results" })).not.toBeInTheDocument();
  });

  it("resumes the current search track instead of reloading it", async () => {
    const { isSameTrack } = await import("@/lib/track/trackIdentity");
    vi.mocked(isSameTrack).mockImplementation((currentTrack, track) => (
      String(currentTrack?.id) === String(track?.id)
    ));

    searchPageMocks.player.currentTrack = {
      id: "ytm-track-1",
      sourceId: "ytm-track-1",
      title: "YT Song",
      artist: "YT Artist",
      album: "YT Album",
      duration: 190,
      year: 2024,
      coverUrl: "/yt-song.jpg",
      canvasColor: "160 70% 45%",
      source: "youtube-music",
    };
    searchPageMocks.player.isPlaying = false;

    renderSearchPage();

    await waitFor(() => {
      expect(screen.getAllByText("Qobuz Artist").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("tab", { name: "YT Music" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "YT Song" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "YT Song" }));

    expect(searchPageMocks.player.togglePlay).toHaveBeenCalledTimes(1);
    expect(searchPageMocks.player.play).not.toHaveBeenCalled();
  });
});
