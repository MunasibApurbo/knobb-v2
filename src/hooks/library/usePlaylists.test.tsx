import { act, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { PlaylistsProvider, usePlaylists } from "@/hooks/library/usePlaylists";

const authMocks = vi.hoisted(() => ({
  user: { id: "user-1" },
}));

const playlistQueryMocks = vi.hoisted(() => ({
  fetchUserPlaylists: vi.fn(),
  invalidateUserPlaylistsCache: vi.fn(),
  subscribeToPlaylistChanges: vi.fn(() => ({ id: "channel-1" })),
  removePlaylistSubscription: vi.fn(async () => {}),
  fetchPlaylistTracks: vi.fn(async () => []),
}));

const playlistMutationMocks = vi.hoisted(() => ({
  createPlaylistRecord: vi.fn(),
  deletePlaylistRecord: vi.fn(),
  deletePlaylistTrackRecord: vi.fn(),
  fetchPlaylistTrackIds: vi.fn(),
  fetchPlaylistTrackRows: vi.fn(),
  insertPlaylistTrackRecord: vi.fn(),
  insertPlaylistTrackRecords: vi.fn(),
  setPlaylistCoverUrl: vi.fn(),
  updatePlaylistRecord: vi.fn(),
  updatePlaylistTrackPosition: vi.fn(),
}));

const storageMocks = vi.hoisted(() => ({
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: authMocks.user,
  }),
}));

vi.mock("@/hooks/playlists/playlistQueries", () => ({
  fetchUserPlaylists: playlistQueryMocks.fetchUserPlaylists,
  invalidateUserPlaylistsCache: playlistQueryMocks.invalidateUserPlaylistsCache,
  subscribeToPlaylistChanges: playlistQueryMocks.subscribeToPlaylistChanges,
  removePlaylistSubscription: playlistQueryMocks.removePlaylistSubscription,
  fetchPlaylistTracks: playlistQueryMocks.fetchPlaylistTracks,
}));

vi.mock("@/hooks/playlists/playlistCollaborators", () => ({
  fetchPlaylistCollaborators: vi.fn(async () => []),
  invitePlaylistCollaborator: vi.fn(async () => ({ ok: true })),
  removePlaylistCollaborator: vi.fn(async () => true),
  updatePlaylistCollaboratorRole: vi.fn(async () => true),
}));

vi.mock("@/hooks/playlists/playlistMutations", () => ({
  createPlaylistRecord: playlistMutationMocks.createPlaylistRecord,
  deletePlaylistRecord: playlistMutationMocks.deletePlaylistRecord,
  deletePlaylistTrackRecord: playlistMutationMocks.deletePlaylistTrackRecord,
  fetchPlaylistTrackIds: playlistMutationMocks.fetchPlaylistTrackIds,
  fetchPlaylistTrackRows: playlistMutationMocks.fetchPlaylistTrackRows,
  insertPlaylistTrackRecord: playlistMutationMocks.insertPlaylistTrackRecord,
  insertPlaylistTrackRecords: playlistMutationMocks.insertPlaylistTrackRecords,
  setPlaylistCoverUrl: playlistMutationMocks.setPlaylistCoverUrl,
  updatePlaylistRecord: playlistMutationMocks.updatePlaylistRecord,
  updatePlaylistTrackPosition: playlistMutationMocks.updatePlaylistTrackPosition,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null } })),
    },
  },
}));

vi.mock("@/lib/utils/appDiagnostics", () => ({
  pushAppDiagnostic: vi.fn(),
}));

vi.mock("@/lib/utils/observability", () => ({
  reportClientError: vi.fn(async () => {}),
}));

vi.mock("@/lib/utils/safeStorage", () => ({
  safeStorageGetItem: (...args: unknown[]) => storageMocks.getItem(...args),
  safeStorageSetItem: (...args: unknown[]) => storageMocks.setItem(...args),
}));

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function wrapper({ children }: { children: ReactNode }) {
  return <PlaylistsProvider>{children}</PlaylistsProvider>;
}

describe("usePlaylists", () => {
  beforeEach(() => {
    authMocks.user = { id: "user-1" };
    storageMocks.getItem.mockReset();
    storageMocks.setItem.mockReset();
    playlistQueryMocks.fetchUserPlaylists.mockReset();
    playlistQueryMocks.invalidateUserPlaylistsCache.mockReset();
    playlistQueryMocks.subscribeToPlaylistChanges.mockClear();
    playlistQueryMocks.removePlaylistSubscription.mockClear();
    playlistQueryMocks.fetchPlaylistTracks.mockClear();
    playlistMutationMocks.createPlaylistRecord.mockReset();
    playlistMutationMocks.deletePlaylistRecord.mockReset();
    playlistMutationMocks.deletePlaylistTrackRecord.mockReset();
    playlistMutationMocks.fetchPlaylistTrackIds.mockReset();
    playlistMutationMocks.fetchPlaylistTrackRows.mockReset();
    playlistMutationMocks.insertPlaylistTrackRecord.mockReset();
    playlistMutationMocks.insertPlaylistTrackRecords.mockReset();
    playlistMutationMocks.setPlaylistCoverUrl.mockReset();
    playlistMutationMocks.updatePlaylistRecord.mockReset();
    playlistMutationMocks.updatePlaylistTrackPosition.mockReset();
  });

  it("hydrates cached playlist summaries immediately while remote sync starts", async () => {
    storageMocks.getItem.mockReturnValue(JSON.stringify([
      {
        id: "playlist-cached",
        name: "Cached Playlist",
        description: "",
        cover_url: "/cached.jpg",
        created_at: "2026-03-08T00:00:00.000Z",
        owner_user_id: "user-1",
        access_role: "owner",
        visibility: "private",
        share_token: "share-cached",
        track_count: 12,
        tracks_loaded: false,
        tracks: [],
      },
    ]));
    const request = deferred<
      Array<{
        id: string;
        name: string;
        description: string;
        cover_url: string | null;
        created_at: string;
        user_id: string;
        visibility: string;
        share_token: string;
        access_role: string;
        track_count: number;
      }>
    >();
    playlistQueryMocks.fetchUserPlaylists.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => usePlaylists(), { wrapper });

    expect(result.current.playlists).toHaveLength(1);
    expect(result.current.playlists[0]?.name).toBe("Cached Playlist");

    await waitFor(() => {
      expect(playlistQueryMocks.fetchUserPlaylists).toHaveBeenCalledWith("user-1");
    });

    request.resolve([]);
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });

  it("keeps playlist detail routes in a resolving state until the first fetch completes", async () => {
    const request = deferred<
      Array<{
        id: string;
        name: string;
        description: string;
        cover_url: string | null;
        created_at: string;
        user_id: string;
        visibility: string;
        share_token: string;
        access_role: string;
        track_count: number;
      }>
    >();
    playlistQueryMocks.fetchUserPlaylists.mockReturnValueOnce(request.promise);

    const { result } = renderHook(() => usePlaylists(), { wrapper });

    expect(result.current.loading).toBe(true);
    expect(result.current.initialized).toBe(false);
    expect(result.current.playlists).toEqual([]);

    request.resolve([
      {
        id: "playlist-1",
        name: "Fresh Playlist",
        description: "",
        cover_url: null,
        created_at: "2026-03-08T00:00:00.000Z",
        user_id: "user-1",
        visibility: "private",
        share_token: "share-token-1",
        access_role: "owner",
        track_count: 0,
      },
    ]);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.initialized).toBe(true);
      expect(result.current.playlists).toHaveLength(1);
      expect(result.current.playlists[0]?.id).toBe("playlist-1");
    });
  });

  it("shares optimistic playlist state across consumers under the provider", async () => {
    playlistQueryMocks.fetchUserPlaylists.mockResolvedValue([]);
    playlistMutationMocks.createPlaylistRecord.mockResolvedValue({
      data: {
        id: "playlist-2",
        name: "Shared State Playlist",
        description: "",
        cover_url: null,
        created_at: "2026-03-08T00:00:00.000Z",
        user_id: "user-1",
        visibility: "private",
        share_token: "share-token-2",
      },
      error: null,
    });

    let creatorValue: ReturnType<typeof usePlaylists> | null = null;
    let readerValue: ReturnType<typeof usePlaylists> | null = null;

    function CreatorConsumer() {
      creatorValue = usePlaylists();
      return null;
    }

    function ReaderConsumer() {
      readerValue = usePlaylists();
      return null;
    }

    render(
      <PlaylistsProvider>
        <CreatorConsumer />
        <ReaderConsumer />
      </PlaylistsProvider>
    );

    await waitFor(() => {
      expect(creatorValue?.initialized).toBe(true);
      expect(readerValue?.initialized).toBe(true);
    });

    let playlistId: string | null = null;

    await act(async () => {
      playlistId = await creatorValue!.createPlaylist("Shared State Playlist");
    });

    expect(playlistId).toBe("playlist-2");

    await waitFor(() => {
      expect(readerValue?.playlists).toHaveLength(1);
      expect(readerValue?.playlists[0]?.id).toBe("playlist-2");
      expect(readerValue?.playlists[0]?.name).toBe("Shared State Playlist");
    });
  });

  it("keeps playlist creation working when the backend returns the legacy playlist shape", async () => {
    playlistQueryMocks.fetchUserPlaylists.mockResolvedValue([]);
    playlistMutationMocks.createPlaylistRecord.mockResolvedValue({
      data: {
        id: "playlist-legacy",
        name: "Legacy Playlist",
        description: "",
        cover_url: null,
        created_at: "2026-03-08T00:00:00.000Z",
        user_id: "user-1",
      },
      error: null,
    });

    const { result } = renderHook(() => usePlaylists(), { wrapper });

    await waitFor(() => {
      expect(result.current.initialized).toBe(true);
    });

    let playlistId: string | null = null;

    await act(async () => {
      playlistId = await result.current.createPlaylist("Legacy Playlist");
    });

    expect(playlistId).toBe("playlist-legacy");

    await waitFor(() => {
      expect(result.current.playlists[0]?.id).toBe("playlist-legacy");
      expect(result.current.playlists[0]?.visibility).toBe("private");
      expect(result.current.playlists[0]?.share_token).toBeTruthy();
    });
  });

  it("keeps legacy zero-count summaries unresolved after tracks were added", async () => {
    playlistQueryMocks.fetchUserPlaylists.mockResolvedValueOnce([]);
    playlistMutationMocks.createPlaylistRecord.mockResolvedValue({
      data: {
        id: "playlist-refresh",
        name: "Refresh Playlist",
        description: "",
        cover_url: null,
        created_at: "2026-03-08T00:00:00.000Z",
        user_id: "user-1",
      },
      error: null,
    });
    playlistMutationMocks.insertPlaylistTrackRecord.mockResolvedValue({
      error: null,
    });
    playlistMutationMocks.insertPlaylistTrackRecords.mockResolvedValue({
      insertedTrackKeys: ["tidal-999"],
      error: null,
    });
    playlistMutationMocks.setPlaylistCoverUrl.mockResolvedValue({
      error: null,
    });

    const { result } = renderHook(() => usePlaylists(), { wrapper });

    await waitFor(() => {
      expect(result.current.initialized).toBe(true);
    });

    let playlistId: string | null = null;

    await act(async () => {
      playlistId = await result.current.createPlaylist("Refresh Playlist");
    });

    await act(async () => {
      await result.current.addTrack(playlistId!, {
        id: "tidal-999",
        tidalId: 999,
        title: "Imported Song",
        artist: "Imported Artist",
        album: "Imported Album",
        duration: 180,
        year: 2024,
        coverUrl: "/cover.jpg",
        canvasColor: "0 0% 0%",
      });
    });

    playlistQueryMocks.fetchUserPlaylists.mockResolvedValueOnce([
      {
        id: "playlist-refresh",
        name: "Refresh Playlist",
        description: "",
        cover_url: null,
        created_at: "2026-03-08T00:00:00.000Z",
        owner_user_id: "user-1",
        access_role: "owner",
        visibility: "private",
        share_token: "share-refresh",
        track_count: 0,
        tracks_loaded: false,
        tracks: [],
      },
    ]);

    await act(async () => {
      await result.current.refresh();
    });

    await waitFor(() => {
      expect(result.current.playlists[0]?.id).toBe("playlist-refresh");
      expect(result.current.playlists[0]?.tracks_loaded).toBe(false);
    });
  });
});
