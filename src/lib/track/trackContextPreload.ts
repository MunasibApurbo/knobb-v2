import {
  filterAudioTracks,
  getAlbumWithTracks,
  getTidalImageUrl,
  hexToHsl,
  tidalTrackToAppTrack,
} from "@/lib/api/musicApi";
import { preloadRouteModule } from "@/lib/navigation/routePreload";
import { buildTrackAlbumPath } from "@/lib/ui/mediaNavigation";
import { getReleaseYear } from "@/lib/utils/releaseDates";
import { preloadLyricsForTrack } from "@/lib/utils/lyricsPanelData";
import type { Track } from "@/types/music";

const inflightAlbumPreloads = new Map<string, Promise<void>>();
const completedAlbumPreloads = new Set<string>();

type PreloadedAlbumSnapshot = {
  albumId: number;
  path: string;
  albumInfo: {
    id: number;
    title: string;
    artist: string;
    artistId?: number;
    coverUrl: string;
    year: number | null;
    canvasColor: string;
  };
  tracks: Track[];
};

const preloadedAlbumSnapshotsById = new Map<number, PreloadedAlbumSnapshot>();
const preloadedAlbumSnapshotsByPath = new Map<string, PreloadedAlbumSnapshot>();

function getAlbumPreloadKey(track: Pick<Track, "albumId" | "source">) {
  const { albumId } = track;
  if (albumId === undefined || albumId === null) {
    return null;
  }

  return `${track.source === "youtube-music" ? "ytm" : "tidal"}:${String(albumId)}`;
}

function normalizeAlbumRoutePath(path: string) {
  return path.split(/[?#]/, 1)[0] || path;
}

function buildAlbumSnapshot(track: Track, path: string, result: Awaited<ReturnType<typeof getAlbumWithTracks>>): PreloadedAlbumSnapshot | null {
  const albumId = typeof track.albumId === "number" ? track.albumId : null;
  if (!albumId) {
    return null;
  }

  const appTracks = filterAudioTracks(result.tracks.map((entry) => tidalTrackToAppTrack(entry)));
  const title = result.album?.title || track.album || appTracks[0]?.album || "Unknown Album";
  const artist = result.album?.artists?.map((entry) => entry.name).join(", ")
    || result.album?.artist?.name
    || track.artist
    || appTracks[0]?.artist
    || "Unknown Artist";
  const artistId = result.album?.artist?.id || appTracks[0]?.artistId;
  const coverUrl = result.album?.cover
    ? getTidalImageUrl(result.album.cover, "750x750")
    : track.coverUrl || appTracks[0]?.coverUrl || "/placeholder.svg";
  const year = getReleaseYear(result.album?.releaseDate, appTracks[0]?.year || track.year) || null;
  const canvasColor = result.album?.vibrantColor
    ? hexToHsl(result.album.vibrantColor)
    : appTracks[0]?.canvasColor || track.canvasColor || "220 70% 55%";

  return {
    albumId,
    path: normalizeAlbumRoutePath(path),
    albumInfo: {
      id: albumId,
      title,
      artist,
      artistId,
      coverUrl,
      year,
      canvasColor,
    },
    tracks: appTracks,
  };
}

function buildOptimisticAlbumSnapshot(track: Track, path: string): PreloadedAlbumSnapshot | null {
  const albumId = typeof track.albumId === "number" ? track.albumId : null;
  if (!albumId) {
    return null;
  }

  return {
    albumId,
    path: normalizeAlbumRoutePath(path),
    albumInfo: {
      id: albumId,
      title: track.album || "Unknown Album",
      artist: track.artist || "Unknown Artist",
      artistId: track.artistId,
      coverUrl: track.coverUrl || "/placeholder.svg",
      year: track.year ?? null,
      canvasColor: track.canvasColor || "220 70% 55%",
    },
    tracks: [track],
  };
}

export function getPreloadedAlbumSnapshot(path: string | null | undefined, albumId?: number | null) {
  if (typeof albumId === "number") {
    const byId = preloadedAlbumSnapshotsById.get(albumId);
    if (byId) {
      return byId;
    }
  }

  if (!path) {
    return null;
  }

  return preloadedAlbumSnapshotsByPath.get(normalizeAlbumRoutePath(path)) ?? null;
}

export function preloadTrackContext(track: Track | null | undefined) {
  if (!track) {
    return;
  }

  preloadLyricsForTrack(track);

  const albumPath = buildTrackAlbumPath(track);
  if (albumPath) {
    void preloadRouteModule(albumPath);
  }

  if (typeof track.albumId !== "number") {
    return;
  }

  const albumPreloadKey = getAlbumPreloadKey(track);
  if (!albumPreloadKey || completedAlbumPreloads.has(albumPreloadKey)) {
    return;
  }

  if (albumPath && !preloadedAlbumSnapshotsById.has(track.albumId)) {
    const optimisticSnapshot = buildOptimisticAlbumSnapshot(track, albumPath);
    if (optimisticSnapshot) {
      preloadedAlbumSnapshotsById.set(optimisticSnapshot.albumId, optimisticSnapshot);
      preloadedAlbumSnapshotsByPath.set(optimisticSnapshot.path, optimisticSnapshot);
    }
  }

  const existingRequest = inflightAlbumPreloads.get(albumPreloadKey);
  if (existingRequest) {
    return;
  }

  const request = getAlbumWithTracks(track.albumId)
    .then((result) => {
      if (albumPath) {
        const snapshot = buildAlbumSnapshot(track, albumPath, result);
        if (snapshot) {
          preloadedAlbumSnapshotsById.set(snapshot.albumId, snapshot);
          preloadedAlbumSnapshotsByPath.set(snapshot.path, snapshot);
        }
      }
      completedAlbumPreloads.add(albumPreloadKey);
    })
    .catch(() => {
      // Let future attempts retry if the background warmup fails.
    })
    .finally(() => {
      inflightAlbumPreloads.delete(albumPreloadKey);
    });

  inflightAlbumPreloads.set(albumPreloadKey, request);
}

export function resetTrackContextPreloadForTests() {
  inflightAlbumPreloads.clear();
  completedAlbumPreloads.clear();
  preloadedAlbumSnapshotsById.clear();
  preloadedAlbumSnapshotsByPath.clear();
}
