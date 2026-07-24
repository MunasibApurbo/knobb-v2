import { musicCore } from "@/lib/api/musicCore";
import {
  mapAlbum as mapSourceAlbum,
  mapArtist as mapSourceArtist,
  mapPlaylist as mapSourcePlaylist,
  mapTrack as mapSourceTrack,
} from "@/lib/api/musicApiTransforms";
import type {
  AlbumResult,
  PlaylistResult,
  TidalAlbum,
  TidalArtist,
  TidalPlaylist,
  TidalTrack,
} from "@/lib/api/musicApiTypes";
import type { Track } from "@/types/music";

type QobuzSearchPayload = {
  data?: {
    albums?: {
      items?: unknown[];
    };
    artists?: {
      items?: unknown[];
    };
    tracks?: {
      items?: unknown[];
    };
    playlists?: {
      items?: unknown[];
    };
    stories?: {
      items?: unknown[];
    };
    most_popular?: {
      items?: unknown[];
    };
  };
};

type QobuzAlbumPayload = {
  data?: unknown;
};

type QobuzArtistPayload = {
  data?: {
    artist?: unknown;
  };
};

const artistCache = new Map<number, TidalArtist>();
const albumCache = new Map<number, TidalAlbum>();
const trackCache = new Map<number, TidalTrack>();
const artistNameCache = new Map<number, string>();
const albumTrackCache = new Map<number | string, TidalTrack[]>();
const albumDetailsRequestCache = new Map<string, Promise<AlbumResult>>();

const QOBUZ_DISCOVERY_QUERIES = [
  "new releases 2026",
  "indie alternative essentials",
  "pop hits 2026",
  "electronic essentials",
  "hip hop essentials",
] as const;
const QOBUZ_CATALOG_OUTAGE_RETRY_MS = 120_000;

let qobuzCatalogUnavailableUntil = 0;

type CatalogFallbackSource = "tidal" | "qobuz";

type SourcedTidalArtist = TidalArtist & { source?: CatalogFallbackSource };
type SourcedTidalAlbum = TidalAlbum & { source?: CatalogFallbackSource };
type SourcedTidalPlaylist = TidalPlaylist & { source?: CatalogFallbackSource };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function getNestedRecord(value: unknown, keys: string[]) {
  if (!isRecord(value)) return null;

  for (const key of keys) {
    const candidate = value[key];
    if (isRecord(candidate)) {
      return candidate;
    }
  }

  return null;
}

function getString(value: unknown, keys: string[]) {
  if (!isRecord(value)) return null;

  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
    if (isRecord(candidate)) {
      const nested = getString(candidate, ["display", "name", "value"]);
      if (nested) return nested;
    }
  }

  return null;
}

function getBoolean(value: unknown, keys: string[]) {
  if (!isRecord(value)) return undefined;

  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "boolean") return candidate;
    if (typeof candidate === "number") return candidate !== 0;
    if (typeof candidate === "string") {
      const normalized = candidate.trim().toLowerCase();
      if (normalized === "true" || normalized === "1") return true;
      if (normalized === "false" || normalized === "0") return false;
    }
  }

  return undefined;
}

function getNumber(value: unknown, keys: string[]) {
  if (!isRecord(value)) return undefined;

  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return candidate;
    }
    if (typeof candidate === "string") {
      const normalized = candidate.trim().replace(/,/g, ".");
      if (/^-?\d+(?:\.\d+)?$/.test(normalized)) {
        const parsed = Number(normalized);
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }
  }

  return undefined;
}

function getQobuzNumericId(value: unknown, keys: string[]) {
  return getNumber(value, ["qobuz_id", "qobuzId", ...keys]);
}

function normalizeReleaseDate(value: unknown) {
  const timestamp = getNumber(value, ["released_at", "releasedAt"]);
  if (timestamp && Number.isFinite(timestamp)) {
    const date = new Date(timestamp * 1000);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().slice(0, 10);
    }
  }

  const raw = getString(value, [
    "release_date_original",
    "releaseDateOriginal",
    "release_date_stream",
    "releaseDateStream",
    "release_date_download",
    "releaseDateDownload",
    "released_at",
    "releasedAt",
  ]);

  if (!raw) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
  if (/^\d{4}$/.test(raw)) return `${raw}-01-01`;
  return undefined;
}

function getStableNumericId(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash * 31) + value.charCodeAt(index)) >>> 0;
  }
  return 1_000_000_000 + (hash % 1_000_000_000);
}

type ImageCandidate = {
  url: string;
  score: number;
};

function isLikelyImageUrl(value: string) {
  return /^https?:\/\//i.test(value) &&
    (/\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(value) || /\/images\//i.test(value));
}

function getImageUrlSizeScore(url: string) {
  const sizeMatch = url.match(/[_/-](\d{2,4})(?:x\d{2,4})?(?=\.(?:avif|gif|jpe?g|png|webp)(?:[?#].*)?$)/i);
  const sizeScore = sizeMatch ? Number.parseInt(sizeMatch[1], 10) : 0;
  if (Number.isFinite(sizeScore) && sizeScore > 0) return Math.min(sizeScore, 1280);
  if (/\/mega\//i.test(url)) return 900;
  if (/\/(?:extra)?large\//i.test(url)) return 760;
  if (/\/medium\//i.test(url)) return 460;
  if (/\/small\//i.test(url)) return 260;
  if (/thumbnail/i.test(url)) return 80;
  return 300;
}

function getImageKeyScore(path: string, preferSquare: boolean) {
  const normalizedPath = path.toLowerCase();
  let score = 0;

  if (/\b(?:mega|extralarge|extra_large)\b/.test(normalizedPath)) score += 900;
  else if (/\blarge\b/.test(normalizedPath)) score += 820;
  else if (/\bmedium\b/.test(normalizedPath)) score += 560;
  else if (/\bsmall\b/.test(normalizedPath)) score += 280;
  else if (/\bthumbnail\b/.test(normalizedPath)) score += 90;

  if (normalizedPath.includes("images300")) score += preferSquare ? 820 : 620;
  if (normalizedPath.includes("images150")) score += preferSquare ? 360 : 260;
  if (normalizedPath.includes("image_rectangle")) score += preferSquare ? 560 : 860;
  if (normalizedPath.includes("image_rectangle_mini")) score += preferSquare ? 260 : 420;
  if (/\b(?:cover|image|picture|portrait|avatar|artwork)\b/.test(normalizedPath)) score += 120;
  if (normalizedPath.endsWith(".url")) score -= 120;

  return score;
}

function collectImageCandidates(
  value: unknown,
  candidates: ImageCandidate[],
  options: { depth?: number; path?: string; preferSquare?: boolean } = {},
) {
  const depth = options.depth || 0;
  const path = options.path || "";
  const preferSquare = options.preferSquare !== false;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("/") || isLikelyImageUrl(trimmed)) {
      candidates.push({
        url: trimmed,
        score: getImageKeyScore(path, preferSquare) + getImageUrlSizeScore(trimmed),
      });
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectImageCandidates(item, candidates, {
        depth: depth + 1,
        path: `${path}[${index}]`,
        preferSquare,
      });
    });
    return;
  }

  if (!isRecord(value) || depth > 4) {
    return;
  }

  const priorityKeys = [
    "image",
    "cover",
    "picture",
    "portrait",
    "avatar",
    "avatarUrl",
    "profilePicture",
    "squareImage",
    "image_rectangle",
    "images300",
    "images150",
    "images",
    "large",
    "extralarge",
    "extra_large",
    "mega",
    "medium",
    "small",
    "thumbnail",
    "url",
    "album",
    "artist",
    "performer",
    "content",
  ];
  const keys = [
    ...priorityKeys.filter((key) => key in value),
    ...Object.keys(value).filter((key) => !priorityKeys.includes(key)),
  ];

  for (const key of keys) {
    if (
      key === "releases" ||
      key === "albums" ||
      key === "tracks" ||
      key === "top_tracks" ||
      key === "topTracks" ||
      key === "similar_artists" ||
      key === "similarArtists" ||
      key === "products" ||
      key === "artists"
    ) {
      continue;
    }
    collectImageCandidates(value[key], candidates, {
      depth: depth + 1,
      path: path ? `${path}.${key}` : key,
      preferSquare,
    });
  }
}

function findImageUrl(value: unknown, options: { preferSquare?: boolean } = {}): string | null {
  const candidates: ImageCandidate[] = [];
  collectImageCandidates(value, candidates, { preferSquare: options.preferSquare !== false });

  return candidates
    .filter((candidate) => candidate.url !== "/placeholder.svg")
    .sort((left, right) => right.score - left.score)[0]?.url || null;
}

function normalizeImageUrl(value: unknown, options: { preferSquare?: boolean } = {}) {
  const url = findImageUrl(value, options);
  if (!url || url === "/placeholder.svg") {
    return "/placeholder.svg";
  }
  if (url.startsWith("/")) {
    return url;
  }
  return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

function normalizeAudioQuality(value: unknown) {
  const bitDepth = getNumber(value, ["maximum_bit_depth", "maximumBitDepth", "bit_depth", "bitDepth"]);
  const rawSampleRate = getNumber(value, ["maximum_sampling_rate", "maximumSamplingRate", "sampling_rate", "samplingRate"]);
  const sampleRateKhz = rawSampleRate && rawSampleRate > 1000 ? rawSampleRate / 1000 : rawSampleRate;

  if (bitDepth && bitDepth >= 24) {
    return sampleRateKhz && sampleRateKhz > 96 ? "MAX" : "HI_RES";
  }

  if (bitDepth && bitDepth >= 16) {
    return "LOSSLESS";
  }

  return "HIGH";
}

function inferAlbumType(trackCount?: number) {
  if (!trackCount || trackCount <= 0) return undefined;
  if (trackCount === 1) return "SINGLE";
  if (trackCount <= 6) return "EP";
  return "ALBUM";
}

function normalizeQobuzReleaseType(rawType: string | null | undefined, trackCount?: number) {
  const normalized = rawType?.trim().toLowerCase();
  if (normalized === "album" || normalized === "albums") return "ALBUM";
  if (normalized === "epsingle" || normalized === "ep-single" || normalized === "single" || normalized === "ep") {
    return trackCount && trackCount > 1 ? "EP" : "SINGLE";
  }
  if (normalized === "live" || normalized === "compilation") return "ALBUM";
  return inferAlbumType(trackCount);
}

function mapQobuzArtist(value: unknown): TidalArtist | null {
  const id = getQobuzNumericId(value, ["id", "artist_id", "artistId"]);
  const name = getString(value, ["name", "artist", "display_name", "displayName"]);
  if (!id || !name) return null;
  const picture = normalizeImageUrl(value);

  const artist: TidalArtist = {
    id,
    name,
    picture: picture === "/placeholder.svg" ? null : picture,
    popularity: 0,
    url: "",
  };

  artistCache.set(id, artist);
  artistNameCache.set(id, name);
  return artist;
}

function mapQobuzPlaylist(value: unknown): TidalPlaylist | null {
  const id = getString(value, ["uuid", "id", "playlist_id", "playlistId"])
    || getNumber(value, ["uuid", "id", "playlist_id", "playlistId"])?.toString();
  const title = getString(value, ["title", "name"]);
  if (!id || !title) return null;

  return {
    uuid: id,
    title,
    description: getString(value, ["description", "subtitle", "summary"]) || "",
    image: normalizeImageUrl(value, { preferSquare: false }),
    squareImage: normalizeImageUrl(value, { preferSquare: true }),
    numberOfTracks: getNumber(value, ["tracks_count", "tracksCount", "track_count", "trackCount", "numberOfTracks"]) || 0,
    duration: getNumber(value, ["duration"]),
    type: "PLAYLIST",
    publicPlaylist: getBoolean(value, ["is_public", "isPublic", "publicPlaylist"]),
    popularity: getNumber(value, ["users_count", "usersCount", "popularity"]) || 0,
    url: getString(value, ["url"]),
  };
}

function mapQobuzAlbum(value: unknown, releaseGroupType?: string): TidalAlbum | null {
  const sourceId = getString(value, ["id", "album_id", "albumId"]);
  const id = getQobuzNumericId(value, ["id", "album_id", "albumId"]) || (sourceId ? getStableNumericId(sourceId) : undefined);
  const title = getString(value, ["title", "name"]);
  if (!id || !title) return null;
  const numberOfTracks = getNumber(value, ["tracks_count", "tracksCount", "track_count", "trackCount"]);
  const rawType = getString(value, ["product_type", "productType", "release_type", "releaseType", "type"]);
  const normalizedType = rawType?.trim().toUpperCase();

  const primaryArtistRecord = getNestedRecord(value, ["artist", "performer"]);
  const primaryArtist = primaryArtistRecord ? mapQobuzArtist(primaryArtistRecord) : null;
  const albumArtists = asArray((isRecord(value) ? value.artists : null) as unknown[])
    .map((artist) => mapQobuzArtist(artist))
    .filter((artist): artist is TidalArtist => Boolean(artist));

  const album: TidalAlbum = {
    id,
    title,
    cover: normalizeImageUrl(value),
    vibrantColor: null,
    releaseDate: normalizeReleaseDate(value),
    numberOfTracks,
    sourceId: sourceId || String(id),
    type: normalizedType === "ALBUM" || normalizedType === "EP" || normalizedType === "SINGLE"
      ? normalizedType
      : normalizeQobuzReleaseType(releaseGroupType || rawType, numberOfTracks),
    artist: primaryArtist ? { id: primaryArtist.id, name: primaryArtist.name } : undefined,
    artists: albumArtists.length > 0
      ? albumArtists.map((artist) => ({ id: artist.id, name: artist.name }))
      : primaryArtist
        ? [{ id: primaryArtist.id, name: primaryArtist.name }]
        : undefined,
  };

  albumCache.set(id, album);
  return album;
}

function buildTrackAlbum(value: unknown, albumRecord: Record<string, unknown> | null): TidalTrack["album"] {
  const albumSource = albumRecord || (isRecord(value) ? value : null);
  const numberOfTracks =
    getNumber(albumSource, ["tracks_count", "tracksCount", "track_count", "trackCount"])
    || getNumber(value, ["tracks_count", "tracksCount", "track_count", "trackCount"]);

  return {
    id: getQobuzNumericId(albumSource, ["id", "album_id", "albumId"])
      || getQobuzNumericId(value, ["album_id", "albumId"])
      || 0,
    title: getString(albumSource, ["title", "name"])
      || getString(value, ["album_title", "albumTitle", "album"])
      || "Unknown Album",
    cover: normalizeImageUrl(albumSource || value),
    vibrantColor: null,
    releaseDate: normalizeReleaseDate(albumSource || value),
    numberOfTracks,
    sourceId: getString(albumSource, ["id", "album_id", "albumId"]) || String(getQobuzNumericId(albumSource, ["id", "album_id", "albumId"]) || ""),
    type: inferAlbumType(numberOfTracks),
  };
}

function mapQobuzTrack(value: unknown): TidalTrack | null {
  const id = getNumber(value, ["id", "track_id", "trackId"]);
  const title = getString(value, ["title", "name"]);
  if (!id || !title) return null;

  const artistRecord = getNestedRecord(value, ["artist", "performer"])
    || getNestedRecord(getNestedRecord(value, ["album"]), ["artist", "performer"]);
  const fallbackArtistName = getString(value, ["artist_name", "artistName"]);
  const artist = artistRecord
    ? mapQobuzArtist(artistRecord)
    : fallbackArtistName
      ? {
          id: getNumber(value, ["artist_id", "artistId"]) || 0,
          name: fallbackArtistName,
          picture: null,
          popularity: 0,
          url: "",
        }
      : null;
  const albumRecord = getNestedRecord(value, ["album"]);
  const album = albumRecord ? (mapQobuzAlbum(albumRecord) || buildTrackAlbum(value, albumRecord)) : buildTrackAlbum(value, null);

  const mainArtist = artist || {
    id: 0,
    name: "Unknown Artist",
    picture: null,
    popularity: 0,
    url: "",
  };
  const artists = [mainArtist]
    .filter((candidate) => candidate.id || candidate.name)
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      type: "MAIN",
    }));

  const track: TidalTrack = {
    id,
    source: "qobuz",
    sourceId: String(id),
    title: getString(value, ["version"]) ? `${title} (${getString(value, ["version"])})` : title,
    duration: Math.round(getNumber(value, ["duration", "duration_seconds", "durationSeconds"]) || 0),
    artist: {
      id: mainArtist.id,
      name: mainArtist.name,
      picture: mainArtist.picture,
    },
    artists,
    album: {
      id: album?.id || 0,
      title: album?.title || "Unknown Album",
      cover: album?.cover || "/placeholder.svg",
      vibrantColor: null,
      releaseDate: album?.releaseDate,
      numberOfTracks: album?.numberOfTracks,
      type: album?.type,
    },
    version: getString(value, ["version"]),
    popularity: 0,
    explicit: Boolean(getNumber(value, ["parental_warning", "parentalWarning"]) || false),
    isrc: getString(value, ["isrc"]),
    audioQuality: normalizeAudioQuality(value),
    replayGain: 0,
    peak: 0,
    isVideo: false,
  };

  trackCache.set(id, track);
  if (mainArtist.id) {
    artistNameCache.set(mainArtist.id, mainArtist.name);
  }
  return track;
}

function withCatalogSource<T extends object>(item: T, source: CatalogFallbackSource): T & { source: CatalogFallbackSource } {
  return {
    ...item,
    source,
  };
}

async function getMonochromeSearchFallback(query: string) {
  const [tracksResult, artistsResult, albumsResult, playlistsResult] = await Promise.allSettled([
    musicCore.searchTracks(query, 30),
    musicCore.searchArtists(query, 20),
    musicCore.searchAlbums(query, 20),
    musicCore.searchPlaylists(query, 12),
  ]);

  const tracks = tracksResult.status === "fulfilled"
    ? tracksResult.value.items
        .map((track) => mapSourceTrack(track))
        .filter((track): track is TidalTrack => Boolean(track))
        .map((track) => {
          const sourcedTrack = withCatalogSource({
            ...track,
            sourceId: track.sourceId || String(track.id),
          }, "tidal");
          trackCache.set(sourcedTrack.id, sourcedTrack);
          if (sourcedTrack.artist?.id && sourcedTrack.artist.name) {
            artistNameCache.set(sourcedTrack.artist.id, sourcedTrack.artist.name);
          }
          return sourcedTrack;
        })
    : [];
  const artists = artistsResult.status === "fulfilled"
    ? artistsResult.value.items
        .map((artist) => mapSourceArtist(artist))
        .filter((artist): artist is TidalArtist => Boolean(artist))
        .map((artist) => {
          const sourcedArtist = withCatalogSource(artist, "tidal");
          artistCache.set(sourcedArtist.id, sourcedArtist);
          artistNameCache.set(sourcedArtist.id, sourcedArtist.name);
          return sourcedArtist;
        })
    : [];
  const albums = albumsResult.status === "fulfilled"
    ? albumsResult.value.items
        .map((album) => mapSourceAlbum(album))
        .filter((album): album is TidalAlbum => Boolean(album))
        .map((album) => withCatalogSource(album, "tidal"))
    : [];
  const playlists = playlistsResult.status === "fulfilled"
    ? playlistsResult.value.items
        .map((playlist) => mapSourcePlaylist(playlist))
        .filter((playlist): playlist is TidalPlaylist => Boolean(playlist))
        .map((playlist) => withCatalogSource(playlist, "tidal"))
    : [];

  return {
    albums,
    artists,
    playlists,
    tracks,
  };
}

function cacheAlbumTracks(albumId: number | string, tracks: TidalTrack[]) {
  albumTrackCache.set(albumId, tracks);
  for (const track of tracks) {
    trackCache.set(track.id, track);
  }
}

function getNumericAlbumCacheId(albumId: number | string) {
  if (typeof albumId === "number" && Number.isFinite(albumId)) return albumId;
  const parsed = Number.parseInt(String(albumId).replace(/^qobuz-/, ""), 10);
  return Number.isFinite(parsed) && !Number.isNaN(parsed) ? parsed : null;
}

function getCachedAlbumTracks(albumId: number | string, cachedAlbum: TidalAlbum | null) {
  const numericAlbumId = getNumericAlbumCacheId(albumId);
  const cacheKeys = [
    albumId,
    String(albumId),
    numericAlbumId,
    cachedAlbum?.sourceId,
    cachedAlbum?.id,
  ].filter((key): key is number | string => key !== null && key !== undefined && key !== "");

  for (const key of cacheKeys) {
    const cachedTracks = albumTrackCache.get(key);
    if (cachedTracks && cachedTracks.length > 0) {
      return cachedTracks;
    }
  }

  return undefined;
}

function hasUsableCover(cover: string | null | undefined) {
  return Boolean(cover && cover !== "/placeholder.svg");
}

function mergeAlbumRecords(...albums: Array<TidalAlbum | null | undefined>) {
  const merged = albums.filter((album): album is TidalAlbum => Boolean(album));
  if (merged.length === 0) return null;

  return merged.reduce<TidalAlbum>((best, candidate) => ({
    ...best,
    ...candidate,
    cover: hasUsableCover(best.cover) ? best.cover : candidate.cover,
    releaseDate: best.releaseDate || candidate.releaseDate,
    numberOfTracks: best.numberOfTracks || candidate.numberOfTracks,
    artist: best.artist || candidate.artist,
    artists: best.artists || candidate.artists,
    type: best.type || candidate.type,
    sourceId: best.sourceId || candidate.sourceId,
  }));
}

function dedupeAlbums(albums: TidalAlbum[]) {
  const albumMap = new Map<number, TidalAlbum>();

  for (const album of albums) {
    if (!album?.id) continue;
    const previous = albumMap.get(album.id);
    albumMap.set(album.id, mergeAlbumRecords(previous, album) || album);
  }

  return Array.from(albumMap.values());
}

function getCachedArtistAlbums(artistId: number, normalizedArtistName: string) {
  const cachedTracks = Array.from(trackCache.values()).filter((track) =>
    track.artist.id === artistId ||
    track.artists?.some((artist) => artist.id === artistId) ||
    track.artist.name.toLowerCase() === normalizedArtistName,
  );

  return dedupeAlbums(
    cachedTracks
      .map((track) => track.album)
      .filter((album): album is TidalAlbum => Boolean(album?.id)),
  );
}

async function hydrateAlbums(albums: TidalAlbum[], limit = 8) {
  const hydrated = await Promise.all(
    albums.slice(0, limit).map(async (album) => {
      const details = await getQobuzAlbumWithTracks(album.sourceId || album.id).catch(() => ({ album: null, tracks: [] as TidalTrack[] }));
      const detailedAlbum = details.album;
      const inferredTrackCount = detailedAlbum?.numberOfTracks || details.tracks.length || album.numberOfTracks;

      return mergeAlbumRecords(album, detailedAlbum ? {
        ...detailedAlbum,
        numberOfTracks: inferredTrackCount,
        type: detailedAlbum.type || inferAlbumType(inferredTrackCount),
      } : {
        ...album,
        numberOfTracks: inferredTrackCount,
        type: album.type || inferAlbumType(inferredTrackCount),
      }) || album;
    }),
  );

  return dedupeAlbums([...hydrated, ...albums.slice(limit)]);
}

function dedupeArtists(artists: TidalArtist[]) {
  const artistMap = new Map<number, TidalArtist>();

  for (const artist of artists) {
    if (!artist?.id) continue;
    artistMap.set(artist.id, artist);
  }

  return Array.from(artistMap.values());
}

function rankQobuzTrackCandidates(tracks: TidalTrack[], artistId: number, artistName: string) {
  const normalizedArtistName = artistName.toLowerCase();

  return dedupeTidalTracks(
    tracks
      .filter((track) =>
        track.artist.id === artistId ||
        track.artists?.some((artist) => artist.id === artistId) ||
        track.artist.name.toLowerCase() === normalizedArtistName,
      ),
  );
}

function dedupeTidalTracks(tracks: TidalTrack[]) {
  const seen = new Set<number>();
  return tracks.filter((track) => {
    if (!track?.id || seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
}

function getSearchItems<T>(payload: QobuzSearchPayload, key: "tracks" | "albums" | "artists" | "playlists", mapper: (value: unknown) => T | null) {
  const items = payload.data?.[key]?.items;
  return asArray(items).map((item) => mapper(item)).filter((item): item is T => Boolean(item));
}

export async function searchQobuzCatalog(query: string) {
  if (Date.now() < qobuzCatalogUnavailableUntil) {
    return getMonochromeSearchFallback(query);
  }

  let payload: QobuzSearchPayload;

  try {
    payload = await musicCore.searchQobuzCatalog(query) as QobuzSearchPayload;
  } catch {
    qobuzCatalogUnavailableUntil = Date.now() + QOBUZ_CATALOG_OUTAGE_RETRY_MS;
    return getMonochromeSearchFallback(query);
  }
  qobuzCatalogUnavailableUntil = 0;

  return {
    artists: getSearchItems(payload, "artists", mapQobuzArtist),
    albums: getSearchItems(payload, "albums", mapQobuzAlbum),
    tracks: getSearchItems(payload, "tracks", mapQobuzTrack),
    playlists: getSearchItems(payload, "playlists", mapQobuzPlaylist),
  };
}

function getQobuzArtistData(payload: QobuzArtistPayload) {
  return payload.data?.artist || payload.data || payload;
}

function getQobuzArtistReleaseAlbums(artistData: unknown) {
  const releases = isRecord(artistData) && Array.isArray(artistData.releases)
    ? artistData.releases
    : [];

  return releases.flatMap((release) => {
    if (!isRecord(release)) return [] as TidalAlbum[];
    const releaseType = getString(release, ["type"]);
    const items = isRecord(release.items)
      ? asArray((release.items as { items?: unknown }).items)
      : asArray(release.items as unknown[] | undefined);

    return items
      .map((item) => mapQobuzAlbum(item, releaseType || undefined))
      .filter((album): album is TidalAlbum => Boolean(album));
  });
}

function getQobuzArtistTracks(artistData: unknown, key: string) {
  if (!isRecord(artistData)) return [] as TidalTrack[];
  const raw = artistData[key];
  const items = isRecord(raw) ? asArray((raw as { items?: unknown }).items) : asArray(raw as unknown[] | undefined);
  return items
    .map((track) => mapQobuzTrack(track))
    .filter((track): track is TidalTrack => Boolean(track));
}

function getQobuzSimilarArtists(artistData: unknown) {
  if (!isRecord(artistData)) return [] as TidalArtist[];
  const raw = artistData.similar_artists || artistData.similarArtists;
  const items = isRecord(raw) ? asArray((raw as { items?: unknown }).items) : asArray(raw as unknown[] | undefined);
  return items
    .map((artist) => mapQobuzArtist(artist))
    .filter((artist): artist is TidalArtist => Boolean(artist));
}

export async function getQobuzArtistCatalog(artistId: number | string) {
  const payload = await musicCore.getQobuzArtistDetails(artistId) as QobuzArtistPayload;
  const artistData = getQobuzArtistData(payload);
  const artist = mapQobuzArtist(artistData);
  const releases = getQobuzArtistReleaseAlbums(artistData);
  const topTracks = getQobuzArtistTracks(artistData, "top_tracks");
  const similarArtists = getQobuzSimilarArtists(artistData);
  const bio = isRecord(artistData) ? getString(artistData, ["biography", "bio"]) || "" : "";

  return {
    artist,
    releases: await hydrateAlbums(dedupeAlbums(releases), 12),
    topTracks,
    similarArtists,
    bio,
  };
}

export async function searchQobuzTracks(query: string, limit = 25) {
  const result = await searchQobuzCatalog(query);
  return result.tracks.slice(0, limit);
}

export async function searchQobuzArtists(query: string, limit = 20) {
  const result = await searchQobuzCatalog(query);
  return result.artists.slice(0, limit);
}

export async function searchQobuzAlbums(query: string, limit = 20) {
  const result = await searchQobuzCatalog(query);
  return result.albums.slice(0, limit);
}

export async function searchQobuzPlaylists(query: string, limit = 20) {
  const result = await searchQobuzCatalog(query);
  return result.playlists.slice(0, limit);
}

function normalizeQobuzTrackAudioQuality(quality: string | null | undefined): Track["audioQuality"] {
  const normalized = String(quality || "").trim().toUpperCase();
  if (normalized === "HI_RES" || normalized === "MAX" || normalized === "HI_RES_LOSSLESS") return "MAX";
  if (normalized === "LOSSLESS") return "LOSSLESS";
  if (normalized === "LOW") return "LOW";
  return "HIGH";
}

export function qobuzTrackToAppTrack(track: TidalTrack): Track {
  const album = track.album;
  const coverUrl = album?.cover || "/placeholder.svg";
  const releaseYear = album?.releaseDate ? Number(album.releaseDate.slice(0, 4)) || 0 : 0;
  const source = track.source === "tidal" || track.source === "hifi" ? "tidal" : "qobuz";
  const idPrefix = source === "tidal" ? "tidal" : "qobuz";

  return {
    id: `${idPrefix}-${track.id}`,
    source,
    sourceId: track.sourceId || String(track.id),
    tidalId: source === "tidal" ? track.id : undefined,
    albumId: album?.id,
    artistId: track.artist?.id,
    artists: track.artists?.map((artist) => ({ id: artist.id, name: artist.name })),
    title: track.version ? `${track.title} (${track.version})` : track.title,
    artist: track.artists?.map((artist) => artist.name).join(", ") || track.artist?.name || "Unknown",
    album: album?.title || "Unknown Album",
    duration: track.duration,
    year: releaseYear,
    releaseDate: album?.releaseDate,
    coverUrl,
    canvasColor: "220 70% 55%",
    replayGain: track.replayGain,
    peak: track.peak,
    audioQuality: normalizeQobuzTrackAudioQuality(track.audioQuality),
    explicit: track.explicit,
    isrc: track.isrc,
    isVideo: false,
    isUnavailable: Boolean(track.isUnavailable),
  };
}

export async function getQobuzTrackInfo(trackId: number) {
  const cached = trackCache.get(trackId);
  if (cached) return cached;

  const searchResult = await searchQobuzTracks(String(trackId), 20);
  const matchedTrack = searchResult.find((track) => track.id === trackId) || null;
  if (!matchedTrack) {
    throw new Error("Qobuz track not found");
  }

  return matchedTrack;
}

async function loadQobuzAlbumWithTracks(albumId: number | string): Promise<AlbumResult> {
  const numericAlbumId = getNumericAlbumCacheId(albumId);
  const cachedAlbum = numericAlbumId ? albumCache.get(numericAlbumId) || null : null;
  const cachedTracks = getCachedAlbumTracks(albumId, cachedAlbum);
  if (cachedAlbum && cachedTracks && cachedTracks.length > 0) {
    return {
      album: cachedAlbum,
      tracks: cachedTracks,
    };
  }

  const lookupIds = [
    cachedAlbum?.sourceId,
    albumId,
    numericAlbumId,
  ].filter((value, index, values): value is number | string =>
    value !== null &&
    value !== undefined &&
    value !== "" &&
    values.findIndex((candidate) => String(candidate) === String(value)) === index,
  );

  for (const lookupId of lookupIds) {
    try {
      const payload = await musicCore.getQobuzAlbumDetails(lookupId) as QobuzAlbumPayload;
      const albumData = payload.data;
      const album = mapQobuzAlbum(albumData) || cachedAlbum;
      const tracks = asArray(getNestedRecord(albumData, ["tracks"])?.items as unknown[])
        .map((track) => mapQobuzTrack(isRecord(track) ? { ...track, album: albumData } : track))
        .filter((track): track is TidalTrack => Boolean(track));

      if (album && tracks.length > 0) {
        cacheAlbumTracks(lookupId, tracks);
        cacheAlbumTracks(albumId, tracks);
        if (album.id) cacheAlbumTracks(album.id, tracks);
        if (album.sourceId) cacheAlbumTracks(album.sourceId, tracks);
        return { album, tracks };
      }
    } catch {
      // Try the next known Qobuz album identifier before falling back to search.
    }
  }

  if (cachedAlbum) {
    const query = [cachedAlbum.artist?.name, cachedAlbum.title].filter(Boolean).join(" ").trim();
    if (query) {
      const matches = await searchQobuzTracks(query, 50);
      const tracks = matches.filter((track) =>
        track.album?.id === cachedAlbum.id ||
        track.album?.id === numericAlbumId ||
        track.album?.sourceId === cachedAlbum.sourceId,
      );
      if (tracks.length > 0) {
        cacheAlbumTracks(albumId, tracks);
        if (cachedAlbum.id) cacheAlbumTracks(cachedAlbum.id, tracks);
        if (cachedAlbum.sourceId) cacheAlbumTracks(cachedAlbum.sourceId, tracks);
        return { album: cachedAlbum, tracks };
      }
    }
  }

  return {
    album: cachedAlbum,
    tracks: [],
  };
}

export async function getQobuzAlbumWithTracks(albumId: number | string): Promise<AlbumResult> {
  const requestKey = String(albumId);
  const cachedRequest = albumDetailsRequestCache.get(requestKey);
  if (cachedRequest) return cachedRequest;

  const request = loadQobuzAlbumWithTracks(albumId);
  albumDetailsRequestCache.set(requestKey, request);

  try {
    return await request;
  } finally {
    albumDetailsRequestCache.delete(requestKey);
  }
}

export async function getQobuzArtistById(artistId: number) {
  const cached = artistCache.get(artistId);
  if (cached) return cached;

  const directArtist = await getQobuzArtistCatalog(artistId).then((result) => result.artist).catch(() => null);
  if (directArtist) return directArtist;

  const searchResult = await searchQobuzArtists(String(artistId), 12);
  const matchedArtist = searchResult.find((artist) => artist.id === artistId) || null;
  if (!matchedArtist) {
    throw new Error("Qobuz artist not found");
  }

  return matchedArtist;
}

export async function getQobuzArtistAlbums(artistId: number) {
  const directCatalog = await getQobuzArtistCatalog(artistId).catch(() => null);
  if (directCatalog?.releases.length) {
    return directCatalog.releases;
  }

  let artistName = artistNameCache.get(artistId);
  if (!artistName) {
    const cachedArtist = artistCache.get(artistId);
    if (cachedArtist?.name) {
      artistName = cachedArtist.name;
      artistNameCache.set(artistId, cachedArtist.name);
    }
  }

  if (!artistName) {
    const artist = await getQobuzArtistById(artistId).catch(() => null);
    if (!artist?.name) {
      return [];
    }
    artistName = artist.name;
  }

  const normalizedArtistName = artistName.toLowerCase();
  const cachedAlbums = getCachedArtistAlbums(artistId, normalizedArtistName);
  if (cachedAlbums.length >= 4) {
    return hydrateAlbums(cachedAlbums);
  }

  const [albums, tracks] = await Promise.all([
    searchQobuzAlbums(artistName, 40).catch(() => [] as TidalAlbum[]),
    searchQobuzTracks(artistName, 80).catch(() => [] as TidalTrack[]),
  ]);

  const searchAlbums = albums.filter((album) =>
    album.artist?.id === artistId ||
    album.artists?.some((artist) => artist.id === artistId) ||
    album.artist?.name.toLowerCase() === normalizedArtistName,
  );

  const trackAlbums = tracks
    .filter((track) =>
      track.artist.id === artistId ||
      track.artists?.some((artist) => artist.id === artistId) ||
      track.artist.name.toLowerCase() === normalizedArtistName,
    )
    .map((track) => track.album)
    .filter((album): album is TidalAlbum => Boolean(album?.id));

  return hydrateAlbums(dedupeAlbums([...cachedAlbums, ...trackAlbums, ...searchAlbums]));
}

export async function getQobuzArtistPopularTracks(artistId: number, limit = 20) {
  const directCatalog = await getQobuzArtistCatalog(artistId).catch(() => null);
  if (directCatalog?.topTracks.length) {
    return directCatalog.topTracks.slice(0, limit);
  }

  let artistName = artistNameCache.get(artistId);
  if (!artistName) {
    const artist = await getQobuzArtistById(artistId).catch(() => null);
    if (!artist?.name) {
      return [];
    }
    artistName = artist.name;
  }

  const tracks = await Promise.all([
    searchQobuzTracks(artistName, Math.max(limit * 4, 40)),
    searchQobuzTracks(`${artistName} essentials`, Math.max(limit * 2, 20)).catch(() => [] as TidalTrack[]),
  ]).then((results) => results.flat());

  return rankQobuzTrackCandidates(tracks, artistId, artistName).slice(0, limit);
}

export async function getQobuzRelatedArtists(artistId: number, limit = 12) {
  const directCatalog = await getQobuzArtistCatalog(artistId).catch(() => null);
  if (directCatalog?.similarArtists.length && directCatalog.similarArtists.length >= limit) {
    return directCatalog.similarArtists.slice(0, limit);
  }

  const artist = await getQobuzArtistById(artistId).catch(() => null);
  if (!artist?.name) return directCatalog?.similarArtists.slice(0, limit) || [];

  const tracks = await getQobuzArtistPopularTracks(artistId, 40);
  const collaborators = tracks.flatMap((track) => track.artists || [])
    .filter((candidate) => candidate.id && candidate.id !== artistId)
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      picture: null,
      popularity: 0,
      url: "",
    } satisfies TidalArtist));

  const discoveryResults = await Promise.all(
    QOBUZ_DISCOVERY_QUERIES.map((query) => searchQobuzArtists(`${artist.name} ${query}`, Math.max(12, Math.ceil(limit / 3))).catch(() => [] as TidalArtist[])),
  );

  return dedupeArtists(
    [
      ...(directCatalog?.similarArtists || []),
      ...collaborators,
      ...discoveryResults
      .flat()
    ]
      .filter((candidate) => candidate.id !== artistId && candidate.name.toLowerCase() !== artist.name.toLowerCase()),
  ).slice(0, limit);
}

export async function getQobuzSimilarAlbums(albumId: number, limit = 20) {
  const albumResult = await getQobuzAlbumWithTracks(albumId).catch(() => ({ album: null, tracks: [] as TidalTrack[] }));
  const artistName = albumResult.album?.artist?.name
    || albumResult.album?.artists?.[0]?.name
    || albumResult.tracks[0]?.artist?.name;
  if (!artistName) return [];

  const [albums, tracks] = await Promise.all([
    searchQobuzAlbums(artistName, Math.max(limit * 2, 24)).catch(() => [] as TidalAlbum[]),
    searchQobuzTracks(artistName, Math.max(limit * 3, 36)).catch(() => [] as TidalTrack[]),
  ]);

  const candidateAlbums = dedupeAlbums([
    ...albums,
    ...tracks.map((track) => track.album).filter((candidate): candidate is TidalAlbum => Boolean(candidate?.id)),
  ]).filter((candidate) => candidate.id !== albumId);

  return hydrateAlbums(candidateAlbums, Math.min(limit, 6)).then((items) => items.slice(0, limit));
}

export async function getQobuzTrackRecommendations(trackId: number, limit = 20) {
  const track = await getQobuzTrackInfo(trackId).catch(() => null);
  if (!track) return [];

  const query = [track.artist.name, track.album?.title || track.title].filter(Boolean).join(" ").trim();
  const searchResults = await searchQobuzTracks(query, Math.max(limit * 3, 36)).catch(() => [] as TidalTrack[]);

  return dedupeTidalTracks(
    searchResults.filter((candidate) => candidate.id !== trackId),
  ).slice(0, limit);
}

export async function getQobuzPlaylistWithTracks(playlistId: string | number): Promise<PlaylistResult> {
  const cleanId = String(playlistId).replace(/^qobuz-/, "");
  try {
    const [playlistPayload, tracksPayload] = await Promise.all([
      musicCore.getQobuzPlaylistDetails(cleanId),
      musicCore.getQobuzPlaylistTracks(cleanId),
    ]);

    const playlistData = playlistPayload?.data || playlistPayload;
    const playlist = mapQobuzPlaylist(playlistData);

    const tracksData = tracksPayload?.data?.items || tracksPayload?.items || tracksPayload?.data || tracksPayload;
    const tracks = asArray(tracksData)
      .map((track) => mapQobuzTrack(track))
      .filter((track): track is TidalTrack => Boolean(track));

    return {
      playlist,
      tracks,
    };
  } catch (error) {
    console.error("Failed to load Qobuz playlist with tracks:", error);
    return {
      playlist: null,
      tracks: [],
    };
  }
}
