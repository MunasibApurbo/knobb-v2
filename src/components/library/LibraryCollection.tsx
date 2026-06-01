import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Album, Library, List, Loader2, Music2, Plus, Search, Settings, Star, UserRound, X } from "@/lib/icons/lucide-wrapper";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import type { PlaylistRouteKind } from "@/lib/ui/mediaNavigation";

import { AlbumContextMenu } from "@/components/context-menu/AlbumContextMenu";
import { ArtistContextMenu } from "@/components/context-menu/ArtistContextMenu";
import { PlaylistContextMenu } from "@/components/context-menu/PlaylistContextMenu";
import { SidebarLibraryCard } from "@/components/sidebar/SidebarLibraryCard";
import { type FilterType } from "@/components/sidebar/sidebarTypes";
import { useSidebarLibraryItems } from "@/components/sidebar/useSidebarLibraryItems";
import type { PlaylistCreateSubmitPayload } from "@/components/playlist/PlaylistCreateDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/contexts/AuthContext";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useLocalFiles } from "@/contexts/LocalFilesContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useTrackSelectionShortcutsContext } from "@/contexts/TrackSelectionShortcutsContext";
import { useFavoritePlaylists } from "@/hooks/library/useFavoritePlaylists";
import { useQobuzLibraryDiscovery } from "@/hooks/library/useQobuzLibraryDiscovery";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { usePlaylists } from "@/hooks/library/usePlaylists";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { LIBRARY_SHORTCUT_COMMAND_EVENT, type LibraryShortcutCommand } from "@/lib/utils/keyboardShortcuts";
import {
  clearActivePlaylistDrag,
  consumePlaylistDrag,
  getPlaylistDragSummary,
  hasPlaylistDragPayload,
  startDeferredPlaylistDrag,
  startPlaylistDrag,
} from "@/lib/playlist/playlistDrag";
import {
  buildAlbumPath,
  buildArtistPath,
  buildPlaylistPath,
} from "@/lib/ui/mediaNavigation";
import {
  filterAudioTracks,
  getAlbumWithTracks,
  getPlaylistWithTracks,
  qobuzTrackToAppTrack,
  tidalTrackToAppTrack,
} from "@/lib/api/musicApi";
import { cn } from "@/lib/utils/utils";
import type { SearchAlbumResult, SearchArtistResult, SearchPlaylistResult } from "@/contexts/SearchContext";

const LazyPlaylistCreateDialog = lazy(async () => {
  const module = await import("@/components/playlist/PlaylistCreateDialog");
  return { default: module.PlaylistCreateDialog };
});

type LibraryCollectionProps = {
  className?: string;
  showSettingsAction?: boolean;
};

type SelectablePlaylistItem = {
  id: string;
  title: string;
  active: boolean;
  playlistId: string;
  playlistKind: PlaylistRouteKind;
};

const LIBRARY_TRANSPARENT_CONTROL_CLASS =
  "border-white/10 bg-[rgba(6,6,6,0.74)] supports-[backdrop-filter]:bg-[rgba(6,6,6,0.5)] supports-[backdrop-filter]:backdrop-blur-3xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.18),0_18px_38px_rgba(0,0,0,0.12)]";

export function LibraryCollection({
  className,
  showSettingsAction = false,
}: LibraryCollectionProps) {
  const { setActiveScope } = useTrackSelectionShortcutsContext();
  const [filter, setFilter] = useState<FilterType>("all");
  const [librarySearchOpen, setLibrarySearchOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [dropTargetItemId, setDropTargetItemId] = useState<string | null>(null);
  const [isLibraryScopeActive, setIsLibraryScopeActive] = useState(false);
  const [selectedPlaylistIds, setSelectedPlaylistIds] = useState<string[]>([]);
  const [lastSelectedPlaylistIndex, setLastSelectedPlaylistIndex] = useState<number | null>(null);
  const { libraryItemStyle, librarySortDefault } = useSettings();
  const [librarySort, setLibrarySort] = useState<"recents" | "alphabetical">(() => librarySortDefault);
  const { user, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { likedSongs, addLikedSong } = useLikedSongs();
  const { localFiles } = useLocalFiles();
  const { savedAlbums } = useSavedAlbums();
  const { favoriteArtists } = useFavoriteArtists();
  const { favoritePlaylists, removeFavoritePlaylist } = useFavoritePlaylists();
  const {
    playlists: userPlaylists,
    createPlaylist,
    importTracksToPlaylist,
    deletePlaylist,
    getLastPlaylistError,
  } = usePlaylists();
  const { motionEnabled } = useMotionPreferences();
  const navigate = useNavigate();
  const location = useLocation();
  const collectionRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const qobuzSuggestionSeed = useMemo(() => {
    const favoriteArtistName = favoriteArtists[0]?.artist_name?.trim();
    if (favoriteArtistName) return favoriteArtistName;
    const savedAlbumArtist = savedAlbums[0]?.album_artist?.trim();
    if (savedAlbumArtist) return savedAlbumArtist;
    const savedPlaylistTitle = favoritePlaylists[0]?.playlist_title?.trim();
    if (savedPlaylistTitle) return savedPlaylistTitle;
    return "";
  }, [favoriteArtists, favoritePlaylists, savedAlbums]);
  const qobuzDiscovery = useQobuzLibraryDiscovery(
    librarySearchOpen ? librarySearch : "",
    librarySearchOpen ? qobuzSuggestionSeed : "",
  );

  const libraryFilters: Array<{ value: Exclude<FilterType, "all">; label: string }> = [
    { value: "playlists", label: t("sidebar.playlists") },
    { value: "albums", label: t("sidebar.albums") },
    { value: "artists", label: t("sidebar.artists") },
  ];

  useEffect(() => {
    const resetDropTarget = () => {
      setDropTargetItemId(null);
      clearActivePlaylistDrag();
    };

    window.addEventListener("dragend", resetDropTarget);
    window.addEventListener("drop", resetDropTarget);

    return () => {
      window.removeEventListener("dragend", resetDropTarget);
      window.removeEventListener("drop", resetDropTarget);
    };
  }, []);

  useEffect(() => {
    setLibrarySort(librarySortDefault);
  }, [librarySortDefault]);

  const handleCreatePlaylistAction = useCallback(() => {
    if (user) {
      setShowCreate(true);
      return;
    }

    navigate("/auth", {
      state: {
        from: `${location.pathname}${location.search}`,
        prompt: "Sign in to create playlists and import playlist transfers.",
      },
    });
  }, [location.pathname, location.search, navigate, user]);

  const handleCreate = useCallback(
    async (payload: PlaylistCreateSubmitPayload) => {
      if (!payload.importRequest) {
        const id = await createPlaylist(payload.name, payload.description, {
          cover_url: payload.coverUrl || null,
          visibility: payload.visibility,
        });
        if (id) {
          toast.success(t("sidebar.playlistCreated", { name: payload.name }));
          setNewName("");
          setShowCreate(false);
          navigate(`/my-playlist/${id}`);
          return;
        }

        toast.error(getLastPlaylistError() || t("sidebar.playlistCreateFailed"));
        return;
      }

      try {
        const playlistId = await createPlaylist(payload.name, payload.description, {
          cover_url: payload.coverUrl || null,
          visibility: payload.visibility,
        });

        if (!playlistId) {
          toast.error(getLastPlaylistError() || t("sidebar.playlistCreateFailed"));
          return;
        }

        setNewName("");
        setShowCreate(false);
        navigate(`/my-playlist/${playlistId}`);

        const progressToastId = toast.loading(`Preparing import for "${payload.name}"...`);

        void (async () => {
          try {
            const { importPlaylist } = await import("@/lib/playlist/playlistImport");
            const importResult = await importPlaylist(payload.importRequest, (progress) => {
              if (progress.stage === "fetching") {
                toast.loading("Fetching playlist source...", { id: progressToastId });
                return;
              }

              toast.loading(
                `Matching tracks ${progress.current}/${progress.total}${progress.currentTrack ? ` · ${progress.currentTrack}` : ""}`,
                { id: progressToastId },
              );
            });

            if (importResult.tracks.length === 0) {
              toast.error("Import finished, but no matching tracks were found", { id: progressToastId });
              return;
            }

            const result = await importTracksToPlaylist(playlistId, importResult.tracks, (progress) => {
              toast.loading(`Adding tracks ${progress.current}/${progress.total} to "${payload.name}"...`, {
                id: progressToastId,
              });
            });

            toast.success(
              result.addedCount > 0
                ? `Imported ${result.addedCount} track${result.addedCount === 1 ? "" : "s"} into "${payload.name}"`
                : `Finished importing "${payload.name}"`,
              { id: progressToastId },
            );

            if (importResult.missingTracks.length > 0) {
              toast.info(
                `${importResult.missingTracks.length} track${importResult.missingTracks.length === 1 ? "" : "s"} could not be matched`,
              );
            }

            if (result.duplicateCount > 0) {
              toast.info(
                `${result.duplicateCount} duplicate track${result.duplicateCount === 1 ? "" : "s"} skipped`,
              );
            }

            if (result.failedCount > 0) {
              toast.error(
                `${result.failedCount} track${result.failedCount === 1 ? "" : "s"} failed to save`,
              );
            }
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Playlist import failed", {
              id: progressToastId,
            });
          }
        })();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Playlist import failed");
      }
    },
    [createPlaylist, getLastPlaylistError, importTracksToPlaylist, navigate, t],
  );

  const openSavedAlbum = useCallback(
    (album: { album_id: number; album_title: string; album_artist: string; album_cover_url: string | null }) => {
      const params = new URLSearchParams({
        title: album.album_title,
        artist: album.album_artist,
      });
      if (album.album_cover_url) params.set("cover", album.album_cover_url);
      navigate(`/album/qobuz-${album.album_id}?${params.toString()}`);
    },
    [navigate],
  );

  const openQobuzAlbum = useCallback((album: SearchAlbumResult) => {
    const path = buildAlbumPath({
      albumId: album.id,
      artistName: album.artist,
      source: "qobuz",
      title: album.title,
    });
    navigate(path, {
      state: {
        albumInfo: {
          artist: album.artist,
          coverUrl: album.coverUrl,
          title: album.title,
        },
      },
    });
  }, [navigate]);

  const openQobuzArtist = useCallback((artist: SearchArtistResult) => {
    navigate(buildArtistPath(artist.id, artist.name, "qobuz"));
  }, [navigate]);

  const openQobuzPlaylist = useCallback((playlist: SearchPlaylistResult) => {
    const path = buildPlaylistPath({ kind: "qobuz", playlistId: String(playlist.id) }) || `/playlist/qobuz-${playlist.id}`;
    navigate(path, {
      state: {
        playlistInfo: {
          coverUrl: playlist.coverUrl,
          description: playlist.description,
          title: playlist.title,
        },
      },
    });
  }, [navigate]);

  const handleDeleteLibraryPlaylist = useCallback(
    async (playlistId: string, playlistName: string, isActive: boolean) => {
      const confirmed = window.confirm(t("sidebar.deletePlaylistConfirm", { name: playlistName }));
      if (!confirmed) return;

      await deletePlaylist(playlistId);
      toast.success(t("sidebar.playlistDeleted"));

      if (isActive) {
        navigate("/app");
      }
    },
    [deletePlaylist, navigate, t],
  );

  const handleLikedSongsDrop = useCallback(
    async (event: DragEvent<HTMLButtonElement>) => {
      if (!hasPlaylistDragPayload(event.dataTransfer)) return;
      event.preventDefault();
      setDropTargetItemId(null);

      const payload = await consumePlaylistDrag(event.dataTransfer);
      if (!payload) return;

      const progressToastId = toast.loading("Adding tracks to Liked Songs...");
      let addedCount = 0;

      for (const track of payload.tracks) {
        try {
          const wasAdded = await addLikedSong(track);
          if (wasAdded) addedCount += 1;
        } catch {
          // Ignore individual track add failures and continue through the payload.
        }
      }

      if (addedCount > 0) {
        toast.success(
          `Added ${addedCount} track${addedCount === 1 ? "" : "s"} to Liked Songs`,
          { id: progressToastId },
        );
      } else {
        toast.info("All tracks are already in Liked Songs", { id: progressToastId });
      }
    },
    [addLikedSong],
  );

  const handlePlaylistCardDragOver = useCallback((event: DragEvent<HTMLButtonElement>, itemId: string) => {
    if (!hasPlaylistDragPayload(event.dataTransfer)) return;
    event.preventDefault();
    if (dropTargetItemId !== itemId) {
      setDropTargetItemId(itemId);
    }
  }, [dropTargetItemId]);

  const handlePlaylistCardDrop = useCallback(
    async (event: DragEvent<HTMLButtonElement>, playlistId: string, playlistName: string) => {
      if (!hasPlaylistDragPayload(event.dataTransfer)) return;
      event.preventDefault();
      setDropTargetItemId(null);

      const progressToastId = toast.loading(`Preparing transfer to "${playlistName}"...`);
      const payload = await consumePlaylistDrag(event.dataTransfer);
      if (!payload) {
        toast.error("Nothing to transfer", { id: progressToastId });
        return;
      }

      if (payload.sourcePlaylistId === playlistId) {
        toast.info(`"${playlistName}" is already the source playlist`, { id: progressToastId });
        return;
      }

      toast.loading(`Adding ${getPlaylistDragSummary(payload)} to "${playlistName}"...`, { id: progressToastId });
      const result = await importTracksToPlaylist(playlistId, payload.tracks, (progress) => {
        toast.loading(`Adding tracks ${progress.current}/${progress.total} to "${playlistName}"...`, {
          id: progressToastId,
        });
      });

      if (result.addedCount > 0) {
        toast.success(
          `Added ${result.addedCount} track${result.addedCount === 1 ? "" : "s"} to "${playlistName}"`,
          { id: progressToastId },
        );
      } else if (result.duplicateCount > 0 && result.failedCount === 0) {
        toast.info(`Everything from ${payload.label} is already in "${playlistName}"`, { id: progressToastId });
      } else {
        toast.error(`No tracks were added to "${playlistName}"`, { id: progressToastId });
      }

      if (result.duplicateCount > 0) {
        toast.info(
          `${result.duplicateCount} duplicate track${result.duplicateCount === 1 ? "" : "s"} skipped`,
        );
      }

      if (result.failedCount > 0) {
        toast.error(
          `${result.failedCount} track${result.failedCount === 1 ? "" : "s"} failed to save`,
        );
      }
    },
    [importTracksToPlaylist],
  );

  const libraryItems = useSidebarLibraryItems({
    favoriteArtists,
    favoritePlaylists,
    filter,
    librarySearch,
    librarySort,
    likedSongs,
    navigate,
    openSavedAlbum,
    pathname: location.pathname,
    search: location.search,
    savedAlbums,
    userPlaylists,
  });

  const selectablePlaylistItems = useMemo<SelectablePlaylistItem[]>(
    () =>
      libraryItems
        .filter((item): item is (typeof libraryItems)[number] & { type: "playlist"; playlistId: string; playlistKind: PlaylistRouteKind } =>
          item.type === "playlist" && Boolean(item.playlistId) && (item.playlistKind === "tidal" || item.playlistKind === "qobuz" || item.playlistKind === "user"))
        .map((item) => ({
          id: item.id,
          title: item.title,
          active: item.active,
          playlistId: item.playlistId,
          playlistKind: item.playlistKind,
        })),
    [libraryItems],
  );

  const selectablePlaylistIndexMap = useMemo(
    () => new Map(selectablePlaylistItems.map((item, index) => [item.id, index])),
    [selectablePlaylistItems],
  );

  useEffect(() => {
    const selectableIds = new Set(selectablePlaylistItems.map((item) => item.id));
    setSelectedPlaylistIds((previous) => previous.filter((id) => selectableIds.has(id)));
    setLastSelectedPlaylistIndex((previous) => (
      selectablePlaylistItems.length === 0
        ? null
        : previous === null || previous < selectablePlaylistItems.length
          ? previous
          : selectablePlaylistItems.length - 1
    ));
  }, [selectablePlaylistItems]);

  const clearPlaylistSelection = useCallback(() => {
    setSelectedPlaylistIds([]);
    setLastSelectedPlaylistIndex(null);
  }, []);

  const selectAllPlaylists = useCallback(() => {
    setSelectedPlaylistIds(selectablePlaylistItems.map((item) => item.id));
    setLastSelectedPlaylistIndex(selectablePlaylistItems.length > 0 ? selectablePlaylistItems.length - 1 : null);
  }, [selectablePlaylistItems]);

  const deleteSelectedPlaylists = useCallback(async () => {
    if (selectedPlaylistIds.length === 0) return;

    const selectedItems = selectablePlaylistItems.filter((item) => selectedPlaylistIds.includes(item.id));
    if (selectedItems.length === 0) return;

    const ownedPlaylists = selectedItems.filter((item) => item.playlistKind === "user");
    const savedPlaylists = selectedItems.filter((item) => item.playlistKind === "tidal" || item.playlistKind === "qobuz");

    const confirmationParts: string[] = [];
    if (ownedPlaylists.length > 0) {
      confirmationParts.push(
        ownedPlaylists.length === 1
          ? `delete "${ownedPlaylists[0].title}"`
          : `delete ${ownedPlaylists.length} playlists`,
      );
    }
    if (savedPlaylists.length > 0) {
      confirmationParts.push(
        savedPlaylists.length === 1
          ? `remove "${savedPlaylists[0].title}" from Your Library`
          : `remove ${savedPlaylists.length} saved playlists from Your Library`,
      );
    }

    const confirmed = window.confirm(
      confirmationParts.length === 1
        ? `Are you sure you want to ${confirmationParts[0]}?`
        : `Are you sure you want to ${confirmationParts.join(" and ")}?`,
    );

    if (!confirmed) return;

    let deletedCount = 0;
    let removedCount = 0;
    const failedIds = new Set<string>();
    let shouldNavigateHome = false;

    for (const item of ownedPlaylists) {
      try {
        await deletePlaylist(item.playlistId);
        deletedCount += 1;
        if (item.active) shouldNavigateHome = true;
      } catch {
        failedIds.add(item.id);
      }
    }

    for (const item of savedPlaylists) {
      try {
        const removed = await removeFavoritePlaylist(item.playlistId, item.playlistKind);
        if (removed) {
          removedCount += 1;
        } else {
          failedIds.add(item.id);
        }
      } catch {
        failedIds.add(item.id);
      }
    }

    if (shouldNavigateHome) {
      navigate("/app");
    }

    setSelectedPlaylistIds(Array.from(failedIds));
    if (failedIds.size === 0) {
      setLastSelectedPlaylistIndex(null);
    }

    if (deletedCount > 0 && removedCount > 0) {
      toast.success(`Deleted ${deletedCount} playlist${deletedCount === 1 ? "" : "s"} and removed ${removedCount} saved playlist${removedCount === 1 ? "" : "s"}`);
    } else if (deletedCount > 0) {
      toast.success(`Deleted ${deletedCount} playlist${deletedCount === 1 ? "" : "s"}`);
    } else if (removedCount > 0) {
      toast.success(`Removed ${removedCount} saved playlist${removedCount === 1 ? "" : "s"} from Your Library`);
    }

    if (failedIds.size > 0) {
      toast.error(`Couldn't remove ${failedIds.size} selected playlist${failedIds.size === 1 ? "" : "s"}`);
    }
  }, [deletePlaylist, navigate, removeFavoritePlaylist, selectablePlaylistItems, selectedPlaylistIds]);

  const focusLibrarySearch = useCallback(() => {
    setIsLibraryScopeActive(true);
    setLibrarySearchOpen(true);

    const focusInput = () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };

    if (typeof window === "undefined") {
      focusInput();
      return;
    }

    window.requestAnimationFrame(focusInput);
  }, []);

  const closeLibrarySearch = useCallback(() => {
    setLibrarySearchOpen(false);
    setLibrarySearch("");
  }, []);

  const libraryShortcutScope = useMemo(
    () => ({
      id: "library-playlists",
      selectedCount: selectedPlaylistIds.length,
      selectAll: selectAllPlaylists,
      clearSelection: clearPlaylistSelection,
      deleteSelection: deleteSelectedPlaylists,
      libraryActions: {
        closeSearch: closeLibrarySearch,
        createPlaylist: handleCreatePlaylistAction,
        focusSearch: focusLibrarySearch,
        setFilter,
        setSort: setLibrarySort,
      },
    }),
    [
      clearPlaylistSelection,
      closeLibrarySearch,
      deleteSelectedPlaylists,
      focusLibrarySearch,
      handleCreatePlaylistAction,
      selectAllPlaylists,
      selectedPlaylistIds.length,
      setFilter,
      setLibrarySort,
    ],
  );

  useEffect(() => {
    if (!isLibraryScopeActive) return;

    setActiveScope(libraryShortcutScope);

    return () => {
      setActiveScope(null);
    };
  }, [isLibraryScopeActive, libraryShortcutScope, setActiveScope]);

  useEffect(() => {
    if (!isLibraryScopeActive) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (collectionRef.current?.contains(target)) return;
      setIsLibraryScopeActive(false);
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (collectionRef.current?.contains(target)) return;
      setIsLibraryScopeActive(false);
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("focusin", handleFocusIn, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("focusin", handleFocusIn, true);
    };
  }, [isLibraryScopeActive]);

  useEffect(() => {
    const handleLibraryShortcutCommand = (event: Event) => {
      const shortcutEvent = event as CustomEvent<LibraryShortcutCommand>;
      const command = shortcutEvent.detail;
      if (!command) return;

      setIsLibraryScopeActive(true);

      if (command.type === "focus-search") {
        focusLibrarySearch();
        return;
      }

      if (command.type === "set-filter") {
        setLibrarySearchOpen(false);
        setLibrarySearch("");
        setFilter(command.filter);
      }
    };

    window.addEventListener(LIBRARY_SHORTCUT_COMMAND_EVENT, handleLibraryShortcutCommand as EventListener);
    return () => {
      window.removeEventListener(LIBRARY_SHORTCUT_COMMAND_EVENT, handleLibraryShortcutCommand as EventListener);
    };
  }, [focusLibrarySearch]);

  const activateLibraryScope = useCallback(() => {
    setIsLibraryScopeActive(true);
    setActiveScope(libraryShortcutScope);
  }, [libraryShortcutScope, setActiveScope]);

  const handleSelectablePlaylistClick = useCallback((event: ReactMouseEvent<HTMLButtonElement>, item: SelectablePlaylistItem, onOpen: () => void) => {
    const itemIndex = selectablePlaylistIndexMap.get(item.id);
    if (itemIndex === undefined) {
      onOpen();
      return;
    }

    if (event.shiftKey && lastSelectedPlaylistIndex !== null) {
      event.preventDefault();
      activateLibraryScope();
      const [start, end] = [lastSelectedPlaylistIndex, itemIndex].sort((left, right) => left - right);
      const rangeIds = selectablePlaylistItems.slice(start, end + 1).map((entry) => entry.id);
      setSelectedPlaylistIds((previous) => Array.from(new Set([...previous, ...rangeIds])));
      return;
    }

    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      activateLibraryScope();
      setSelectedPlaylistIds((previous) =>
        previous.includes(item.id)
          ? previous.filter((id) => id !== item.id)
          : [...previous, item.id],
      );
      setLastSelectedPlaylistIndex(itemIndex);
      return;
    }

    setIsLibraryScopeActive(false);
    clearPlaylistSelection();
    setLastSelectedPlaylistIndex(itemIndex);
    onOpen();
  }, [
    activateLibraryScope,
    clearPlaylistSelection,
    lastSelectedPlaylistIndex,
    selectablePlaylistIndexMap,
    selectablePlaylistItems,
  ]);

  const renderLibraryItem = useCallback((item: (typeof libraryItems)[number], index: number) => {
    const canAcceptPlaylistDrop = item.type === "liked" || (item.type === "playlist" && item.playlistKind === "user");
    const canDragLibraryItem = item.type !== "artist";
    const isSelectablePlaylist = item.type === "playlist" && Boolean(item.playlistId) && (item.playlistKind === "tidal" || item.playlistKind === "qobuz" || item.playlistKind === "user");
    const isSelected = isSelectablePlaylist && selectedPlaylistIds.includes(item.id);

    const card = (
      <SidebarLibraryCard
        key={item.id}
        itemType={item.type}
        title={item.title}
        subtitle={item.subtitle}
        imageUrl={item.imageUrl}
        artistId={item.artistId}
        active={item.active}
        isDropTarget={dropTargetItemId === item.id}
        variant={item.variant}
        layout={libraryItemStyle}
        prioritizeImageLoading={index < (libraryItemStyle === "list" ? 8 : 6)}
        selected={isSelected}
        data-library-selectable-playlist={isSelectablePlaylist ? "true" : undefined}
        onFocus={() => {
          activateLibraryScope();
        }}
        onClick={(event) => {
          if (isSelectablePlaylist && item.playlistId && (item.playlistKind === "tidal" || item.playlistKind === "qobuz" || item.playlistKind === "user")) {
            handleSelectablePlaylistClick(event, {
              id: item.id,
              title: item.title,
              active: item.active,
              playlistId: item.playlistId,
              playlistKind: item.playlistKind,
            }, item.onClick);
            return;
          }

          setIsLibraryScopeActive(false);
          clearPlaylistSelection();
          item.onClick();
        }}
        onDragLeave={() => {
          if (dropTargetItemId === item.id) {
            setDropTargetItemId(null);
          }
        }}
        onDragOver={(event) => {
          if (!canAcceptPlaylistDrop) return;
          handlePlaylistCardDragOver(event, item.id);
        }}
        onDrop={(event) => {
          if (item.type === "liked") {
            void handleLikedSongsDrop(event);
            return;
          }
          if (!item.playlistId || item.playlistKind !== "user") return;
          void handlePlaylistCardDrop(event, item.playlistId, item.title);
        }}
        draggable={canDragLibraryItem}
        onDragStart={(event) => {
          if (item.type === "liked") {
            startPlaylistDrag(event.dataTransfer, {
              label: item.title,
              source: "playlist",
              tracks: likedSongs,
            });
            return;
          }

          if (item.type === "local") {
            startPlaylistDrag(event.dataTransfer, {
              label: item.title,
              source: "playlist",
              tracks: localFiles,
            });
            return;
          }

          if (item.type === "album" && item.albumId) {
            startDeferredPlaylistDrag(event.dataTransfer, `${item.title} album`, async () => {
              const { tracks } = await getAlbumWithTracks(item.albumId!);
              const appTracks = filterAudioTracks(tracks.map((track) => tidalTrackToAppTrack(track)));
              if (appTracks.length === 0) return null;
              return {
                label: item.title,
                source: "album",
                tracks: appTracks,
              };
            });
            return;
          }

          if (item.type !== "playlist" || !item.playlistId) return;

          if (item.playlistKind === "tidal" || item.playlistKind === "qobuz") {
            startDeferredPlaylistDrag(event.dataTransfer, `${item.title} playlist`, async () => {
              const isQobuz = item.playlistKind === "qobuz";
              const queryId = isQobuz ? `qobuz-${item.playlistId}` : item.playlistId!;
              const { tracks } = await getPlaylistWithTracks(queryId);
              const appTracks = filterAudioTracks(tracks.map((track) => 
                isQobuz ? qobuzTrackToAppTrack(track) : tidalTrackToAppTrack(track)
              ));
              if (appTracks.length === 0) return null;
              return {
                label: item.title,
                source: "playlist",
                tracks: appTracks,
              };
            });
            return;
          }

          if (item.playlistKind !== "user") return;
          const sourcePlaylist = userPlaylists.find((entry) => entry.id === item.playlistId);
          if (!sourcePlaylist) return;
          startPlaylistDrag(event.dataTransfer, {
            label: sourcePlaylist.name,
            source: "playlist",
            sourcePlaylistId: sourcePlaylist.id,
            tracks: sourcePlaylist.tracks,
          });
        }}
        onDragEnd={() => {
          clearActivePlaylistDrag();
        }}
      />
    );

    if (item.type === "liked") {
      return (
        <PlaylistContextMenu
          key={item.id}
          title={item.title}
          kind="liked"
          tracks={likedSongs}
          coverUrl={item.imageUrl}
        >
          {card}
        </PlaylistContextMenu>
      );
    }

    if (item.type === "playlist" && item.playlistId) {
      const playlist = userPlaylists.find((entry) => entry.id === item.playlistId);
      return (
        <PlaylistContextMenu
          key={item.id}
          title={item.title}
          playlistId={item.playlistId}
          shareToken={item.playlistShareToken}
          coverUrl={item.imageUrl}
          kind={item.playlistKind}
          visibility={playlist?.visibility}
          tracks={playlist?.tracks}
          onDelete={item.playlistKind === "user"
            ? () => void handleDeleteLibraryPlaylist(item.playlistId!, item.title, item.active)
            : undefined}
        >
          {card}
        </PlaylistContextMenu>
      );
    }

    if (item.type === "album" && item.albumId) {
      return (
        <AlbumContextMenu
          key={item.id}
          albumId={item.albumId}
          title={item.title}
          artist={item.albumArtist || item.subtitle || "Unknown Artist"}
          coverUrl={item.imageUrl}
        >
          {card}
        </AlbumContextMenu>
      );
    }

    if (item.type === "artist" && item.artistId) {
      return (
        <ArtistContextMenu
          key={item.id}
          artistId={item.artistId}
          artistName={item.title}
          artistImageUrl={item.imageUrl}
        >
          {card}
        </ArtistContextMenu>
      );
    }

    return card;
  }, [
    activateLibraryScope,
    clearPlaylistSelection,
    dropTargetItemId,
    handleDeleteLibraryPlaylist,
    handleLikedSongsDrop,
    handlePlaylistCardDragOver,
    handlePlaylistCardDrop,
    handleSelectablePlaylistClick,
    libraryItemStyle,
    likedSongs,
    localFiles,
    selectedPlaylistIds,
    userPlaylists,
  ]);

  const actionButtonClassName =
    "menu-sweep-hover relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/8 bg-white/[0.03] supports-[backdrop-filter]:bg-white/[0.01] supports-[backdrop-filter]:backdrop-blur-xl text-white/70 transition-[background-color,border-color,color,transform] hover:border-white/14 hover:bg-white/[0.06] hover:text-white";

  const hasQobuzDiscoveryResults =
    qobuzDiscovery.results.artists.length > 0 ||
    qobuzDiscovery.results.albums.length > 0 ||
    qobuzDiscovery.results.playlists.length > 0 ||
    qobuzDiscovery.results.tracks.length > 0;

  const renderQobuzDiscoveryRow = ({
    imageUrl,
    label,
    onClick,
    rounded = false,
    subtitle,
    title,
    type,
  }: {
    imageUrl?: string | null;
    label: string;
    onClick: () => void;
    rounded?: boolean;
    subtitle: string;
    title: string;
    type: "album" | "artist" | "playlist" | "track";
  }) => {
    const Icon = type === "artist" ? UserRound : type === "album" ? Album : type === "track" ? Music2 : List;

    return (
      <button
        key={`${type}-${title}-${subtitle}`}
        type="button"
        onClick={() => {
          setIsLibraryScopeActive(false);
          clearPlaylistSelection();
          onClick();
        }}
        className="menu-sweep-hover group relative flex w-full items-center gap-3 overflow-hidden rounded-[calc(var(--control-radius)+6px)] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.07] focus-visible:outline-none"
      >
        <span className={`relative h-11 w-11 shrink-0 overflow-hidden bg-white/[0.06] ${rounded ? "website-avatar rounded-full" : "rounded-[var(--control-radius)]"}`}>
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
              onError={(event) => {
                (event.target as HTMLImageElement).src = "/placeholder.svg";
              }}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <Icon className="h-5 w-5 text-white/52" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.86rem] font-semibold leading-tight text-white/90 group-hover:text-white">
            {title}
          </span>
          <span className="mt-0.5 block truncate text-[0.72rem] font-medium leading-tight text-white/48 group-hover:text-white/68">
            {subtitle}
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-white/8 bg-white/[0.04] px-2 py-1 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-white/45 group-hover:text-white/70">
          {label}
        </span>
      </button>
    );
  };

  const renderQobuzDiscovery = () => {
    if (!librarySearchOpen || !qobuzDiscovery.activeQuery) return null;

    const heading = qobuzDiscovery.isSuggestionMode ? "Qobuz suggestions" : "Qobuz results";
    const helper = qobuzDiscovery.isSuggestionMode
      ? `Based on ${qobuzDiscovery.activeQuery}`
      : `Search Qobuz for ${qobuzDiscovery.activeQuery}`;

    return (
      <div className="mx-3 mb-5 mt-3 overflow-hidden rounded-[calc(var(--panel-radius)-6px)] border border-white/8 bg-white/[0.025]">
        <div className="flex items-center justify-between gap-3 border-b border-white/6 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[0.72rem] font-black uppercase tracking-[0.16em] text-white/78">{heading}</p>
            <p className="mt-0.5 truncate text-[0.72rem] font-medium text-white/42">{helper}</p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--player-waveform)/0.14)] text-[hsl(var(--player-waveform))]">
            {qobuzDiscovery.status === "loading" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Star className="h-4 w-4" />
            )}
          </span>
        </div>

        <div className="space-y-1 p-1.5">
          {qobuzDiscovery.status === "error" ? (
            <div className="px-3 py-4 text-xs font-medium text-white/48">
              {qobuzDiscovery.error || "Qobuz discovery is temporarily unavailable."}
            </div>
          ) : qobuzDiscovery.status === "loading" && !hasQobuzDiscoveryResults ? (
            <div className="px-3 py-4 text-xs font-medium text-white/48">
              Loading Qobuz matches...
            </div>
          ) : !hasQobuzDiscoveryResults ? (
            <div className="px-3 py-4 text-xs font-medium text-white/48">
              No Qobuz matches yet.
            </div>
          ) : (
            <>
              {qobuzDiscovery.results.artists.slice(0, 4).map((artist) =>
                renderQobuzDiscoveryRow({
                  imageUrl: artist.imageUrl,
                  label: "Artist",
                  onClick: () => openQobuzArtist(artist),
                  rounded: true,
                  subtitle: qobuzDiscovery.isSuggestionMode ? "Similar artist" : "Artist profile",
                  title: artist.name,
                  type: "artist",
                }),
              )}
              {qobuzDiscovery.results.albums.slice(0, 4).map((album) =>
                renderQobuzDiscoveryRow({
                  imageUrl: album.coverUrl,
                  label: "Album",
                  onClick: () => openQobuzAlbum(album),
                  subtitle: album.artist,
                  title: album.title,
                  type: "album",
                }),
              )}
              {qobuzDiscovery.results.playlists.slice(0, 3).map((playlist) =>
                renderQobuzDiscoveryRow({
                  imageUrl: playlist.coverUrl,
                  label: "Mix",
                  onClick: () => openQobuzPlaylist(playlist),
                  subtitle: playlist.trackCount > 0 ? `${playlist.trackCount} songs` : "Qobuz playlist",
                  title: playlist.title,
                  type: "playlist",
                }),
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={collectionRef}
      className={cn("flex min-h-0 flex-1 flex-col", className)}
      onFocusCapture={() => setIsLibraryScopeActive(true)}
      onPointerDownCapture={() => setIsLibraryScopeActive(true)}
    >
      <div className="flex h-12 shrink-0 items-center justify-between pl-4 pr-4 mt-4">
        <div className="flex min-w-0 items-center gap-3 text-white/80 pl-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center">
            <Library className="h-[18px] w-[18px]" />
          </span>
          <span className="truncate text-sm font-bold tracking-tight">{t("sidebar.yourLibrary")}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="group sidebar-control icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0"
            onClick={handleCreatePlaylistAction}
            title={user ? t("sidebar.newPlaylist") : "Sign in to create playlist"}
            aria-label={user ? t("sidebar.newPlaylist") : "Sign in to create playlist"}
          >
            <Plus className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
          </button>
          {showSettingsAction ? (
            <button
              type="button"
              className="group sidebar-control icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0"
              onClick={() => navigate("/settings")}
              title={t("nav.settings")}
              aria-label={t("nav.settings")}
            >
              <Settings className="h-5 w-5 transition-transform duration-300 group-hover:rotate-45" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="library-filter-row flex w-full items-center gap-1.5 pl-3 pr-3 py-2 select-none">
        {libraryFilters.map((libraryFilter) => {
          const active = filter === libraryFilter.value;

          return (
            <button
              key={libraryFilter.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(active ? "all" : libraryFilter.value)}
              className={`library-filter-button menu-sweep-hover group relative flex h-8 min-w-0 flex-1 overflow-hidden rounded-full border px-3 text-[11px] font-semibold tracking-tight transition-[background-color,border-color,color,box-shadow] ${
                active
                  ? "border-transparent bg-[hsl(var(--player-waveform))] text-black shadow-[0_6px_15px_rgba(0,0,0,0.3)]"
                  : "border-white/5 bg-white/[0.03] hover:border-white/12 hover:bg-white/[0.08] text-white/64 hover:text-white"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId={motionEnabled ? "library-filter" : undefined}
                  className="absolute inset-0 bg-[hsl(var(--player-waveform))]"
                />
              ) : null}
              <span className="library-filter-label relative z-10 flex h-full min-w-0 w-full items-center justify-center px-1">
                <span className="truncate">{libraryFilter.label}</span>
                {active ? <X className="ml-1 h-2.5 w-2.5 shrink-0 opacity-60 transition-all group-hover:rotate-90 group-hover:opacity-100" /> : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex w-full shrink-0 items-center gap-2 pl-4 pr-4 py-2 border-b border-white/5">
        {librarySearchOpen ? (
          <div className="flex h-10 w-full items-center gap-2 rounded-full border border-white/8 bg-white/[0.04] px-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center text-white/60">
              <Search className="h-[18px] w-[18px]" />
            </span>
            <input
              ref={searchInputRef}
              autoFocus
              value={librarySearch}
              onChange={(event) => setLibrarySearch(event.target.value)}
              placeholder={t("sidebar.searchLibraryPlaceholder")}
              className="w-full bg-transparent text-xs font-semibold text-foreground outline-none placeholder:text-muted-foreground/60"
            />
            <button
              type="button"
              onClick={() => {
                closeLibrarySearch();
              }}
              className="group menu-sweep-hover flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/60 transition-all hover:text-white"
              aria-label="Close library search"
            >
              <X className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setLibrarySearchOpen(true)}
              className="group sidebar-control icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0"
              aria-label={t("sidebar.searchLibraryPlaceholder")}
            >
              <Search className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="menu-sweep-hover flex h-9 min-w-0 flex-1 items-center justify-end gap-2 overflow-hidden rounded-full border border-white/5 bg-white/[0.03] pl-3.5 pr-2.5 text-[11px] font-semibold tracking-tight text-white/70 transition-all outline-none hover:border-white/12 hover:bg-white/[0.06] hover:text-white"
                  aria-label="Sort library"
                >
                  <span className="truncate leading-none">{librarySort === "recents" ? t("sidebar.recents") : t("sidebar.alphabetical")}</span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center text-white/50">
                    <List className="h-4.5 w-4.5" />
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem
                  onClick={() => setLibrarySort("recents")}
                  className={librarySort === "recents" ? "font-medium text-[hsl(var(--player-waveform))]" : "text-white"}
                >
                  {t("sidebar.recents")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setLibrarySort("alphabetical")}
                  className={librarySort === "alphabetical" ? "font-medium text-[hsl(var(--player-waveform))]" : "text-white"}
                >
                  {t("sidebar.alphabetical")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>

      <ScrollArea className="sidebar-scroll-area flex-1 px-0 pb-0 shadow-inner">
        <div className={libraryItemStyle === "list" ? "space-y-1 pl-6 pr-4 py-2" : "space-y-0 pb-0"}>
          {libraryItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              {librarySearch.trim() ? "No saved matches found" : t("sidebar.noMatchesFound")}
            </div>
          ) : (
            libraryItems.map((item, index) => renderLibraryItem(item, index))
          )}
        </div>
        {renderQobuzDiscovery()}
      </ScrollArea>

      {showCreate ? (
        <Suspense fallback={null}>
          <LazyPlaylistCreateDialog
            open={showCreate}
            onOpenChange={setShowCreate}
            title={t("sidebar.newPlaylist")}
            placeholder={t("sidebar.playlistNamePlaceholder")}
            value={newName}
            onValueChange={setNewName}
            onSubmit={handleCreate}
            allowImports
            disabled={authLoading || !user}
            submitLabel={t("sidebar.createPlaylist")}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
