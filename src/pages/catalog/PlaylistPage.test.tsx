import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import PlaylistPage from "@/pages/catalog/PlaylistPage";

const playlistPageMocks = vi.hoisted(() => ({
  getPlaylistWithTracks: vi.fn(() => new Promise(() => undefined)),
  play: vi.fn(),
  togglePlay: vi.fn(),
  isFavoritePlaylist: vi.fn(() => false),
  toggleFavoritePlaylist: vi.fn(async () => true),
}));

vi.mock("@/lib/api/musicApi", () => ({
  filterAudioTracks: (tracks: unknown[]) => tracks,
  getPlaylistWithTracks: (...args: unknown[]) => playlistPageMocks.getPlaylistWithTracks(...args),
  getTidalImageUrl: vi.fn(() => "/playlist-cover.jpg"),
  tidalTrackToAppTrack: vi.fn((track: unknown) => track),
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayer: () => ({
    play: playlistPageMocks.play,
    currentTrack: null,
    isPlaying: false,
    togglePlay: playlistPageMocks.togglePlay,
  }),
}));

vi.mock("@/contexts/LikedSongsContext", () => ({
  useLikedSongs: () => ({
    isLiked: () => false,
    toggleLike: vi.fn(),
  }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: null,
  }),
}));

vi.mock("@/contexts/SettingsContext", () => ({
  useSettings: () => ({
    downloadFormat: "mp3",
  }),
}));

vi.mock("@/hooks/library/useFavoritePlaylists", () => ({
  useFavoritePlaylists: () => ({
    isFavoritePlaylist: playlistPageMocks.isFavoritePlaylist,
    toggleFavoritePlaylist: playlistPageMocks.toggleFavoritePlaylist,
  }),
}));

vi.mock("@/hooks/ui/useEmbedMode", () => ({
  useEmbedMode: () => false,
}));

vi.mock("@/hooks/ui/usePageMetadata", () => ({
  usePageMetadata: () => undefined,
}));

vi.mock("@/lib/audio/downloadHelpers", () => ({
  downloadTracks: vi.fn(),
}));

vi.mock("@/lib/playlist/playlistDrag", () => ({
  startPlaylistDrag: vi.fn(),
}));

vi.mock("@/lib/track/trackIdentity", () => ({
  isSameTrack: vi.fn(() => false),
}));

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, ...props }: { children: ReactNode }) => <div {...props}>{children}</div>,
  },
}));

vi.mock("@/components/layout/PageTransition", () => ({
  PageTransition: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/detail/DetailActionBar", () => ({
  DETAIL_ACTION_BUTTON_CLASS: "detail-action-button",
  DETAIL_PRIMARY_ACTION_BUTTON_CLASS: "detail-primary-action-button",
  DetailActionBar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/detail/DetailHero", () => ({
  DetailHero: ({ title }: { title: ReactNode }) => <h1>{title}</h1>,
}));

vi.mock("@/components/playlist/PlaylistDragAction", () => ({
  PlaylistDragAction: ({ payload }: { payload: { label: string } }) => (
    <div data-testid="playlist-drag-action">{payload.label}</div>
  ),
}));

vi.mock("@/components/playlist/PlaylistShareDropdownButton", () => ({
  PlaylistShareDropdownButton: ({ title }: { title: string }) => (
    <button type="button">{title}</button>
  ),
}));

vi.mock("@/components/playlist/PlaylistLink", () => ({
  PlaylistLink: ({ title }: { title: string }) => <span>{title}</span>,
}));

vi.mock("@/components/context-menu/PlaylistContextMenu", () => ({
  PlaylistContextMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/context-menu/TrackContextMenu", () => ({
  TrackContextMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/track/VirtualizedTrackList", () => ({
  VirtualizedTrackList: () => null,
}));

vi.mock("@/components/detail/TrackListRow", () => ({
  TrackListRow: () => null,
}));

describe("PlaylistPage", () => {
  beforeEach(() => {
    playlistPageMocks.getPlaylistWithTracks.mockClear();
    playlistPageMocks.play.mockReset();
    playlistPageMocks.togglePlay.mockReset();
    playlistPageMocks.isFavoritePlaylist.mockReset();
    playlistPageMocks.isFavoritePlaylist.mockReturnValue(false);
    playlistPageMocks.toggleFavoritePlaylist.mockReset();
    playlistPageMocks.toggleFavoritePlaylist.mockResolvedValue(true);
  });

  it("renders loading-safe fallback content before playlist details resolve", () => {
    render(
      <MemoryRouter initialEntries={["/playlist/tidal-123"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/playlist/:id" element={<PlaylistPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getAllByText("Playlist").length).toBeGreaterThan(0);
    expect(screen.getByTestId("playlist-drag-action")).toHaveTextContent("Playlist");
  });
});
