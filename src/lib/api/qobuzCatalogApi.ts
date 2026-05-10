import { musicCore } from "@/lib/api/musicCore";
import type {
  AlbumResult,
  TidalAlbum,
  TidalArtist,
  TidalTrack,
} from "@/lib/api/musicApiTypes";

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
  };
};

type QobuzAlbumPayload = {
  data?: unknown;
};

const artistCache = new Map<number, TidalArtist>();
const albumCache = new Map<number, TidalAlbum>();
const trackCache = new Map<number, TidalTrack>();
const artistNameCache = new Map<number, string>();
const albumTrackCache = new Map<number, TidalTrack[]>();

const QOBUZ_DISCOVERY_QUERIES = [
  "new releases 2026",
  "indie alternative essentials",
  "pop hits 2026",
  "electronic essentials",
  "hip hop essentials",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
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
  }

  return null;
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

function findImageUrl(value: unknown, depth = 0): string | null {
  if (typeof value === "string" && /^https?:\/\//i.test(value)) {
    return value;
  }

  if (!isRecord(value) || depth > 2) {
    return null;
  }

  const direct = getString(value, [
    "large",
    "extralarge",
    "extra_large",
    "medium",
    "small",
    "thumbnail",
    "url",
    "cover",
    "picture",
  ]);
  if (direct && /^https?:\/\//i.test(direct)) {
    return direct;
  }

  for (const key of ["image", "images", "album", "artist", "performer"]) {
    const nested = value[key];
    const nestedUrl = findImageUrl(nested, depth + 1);
    if (nestedUrl) {
      return nestedUrl;
    }
  }

  return null;
}

function normalizeImageUrl(value: unknown) {
  return findImageUrl(value) || "/placeholder.svg";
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

function mapQobuzAlbum(value: unknown): TidalAlbum | null {
  const id = getQobuzNumericId(value, ["id", "album_id", "albumId"]);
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
    type: normalizedType === "ALBUM" || normalizedType === "EP" || normalizedType === "SINGLE"
      ? normalizedType
      : inferAlbumType(numberOfTracks),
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
    source: "tidal",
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

function cacheAlbumTracks(albumId: number, tracks: TidalTrack[]) {
  albumTrackCache.set(albumId, tracks);
  for (const track of tracks) {
    trackCache.set(track.id, track);
  }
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
      const details = await getQobuzAlbumWithTracks(album.id).catch(() => ({ album: null, tracks: [] as TidalTrack[] }));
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

function getSearchItems<T>(payload: QobuzSearchPayload, key: "tracks" | "albums" | "artists", mapper: (value: unknown) => T | null) {
  const items = payload.data?.[key]?.items;
  return asArray(items).map((item) => mapper(item)).filter((item): item is T => Boolean(item));
}

export async function searchQobuzCatalog(query: string) {
  const payload = await musicCore.searchQobuzCatalog(query) as QobuzSearchPayload;

  return {
    artists: getSearchItems(payload, "artists", mapQobuzArtist),
    albums: getSearchItems(payload, "albums", mapQobuzAlbum),
    tracks: getSearchItems(payload, "tracks", mapQobuzTrack),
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

export async function getQobuzAlbumWithTracks(albumId: number): Promise<AlbumResult> {
  const cachedAlbum = albumCache.get(albumId) || null;
  const cachedTracks = albumTrackCache.get(albumId);
  if (cachedAlbum && cachedTracks && cachedTracks.length > 0) {
    return {
      album: cachedAlbum,
      tracks: cachedTracks,
    };
  }

  try {
    const payload = await musicCore.getQobuzAlbumDetails(albumId) as QobuzAlbumPayload;
    const albumData = payload.data;
    const album = mapQobuzAlbum(albumData) || cachedAlbum;
    const tracks = asArray(getNestedRecord(albumData, ["tracks"])?.items as unknown[])
      .map((track) => mapQobuzTrack(track))
      .filter((track): track is TidalTrack => Boolean(track));

    if (album && tracks.length > 0) {
      cacheAlbumTracks(albumId, tracks);
      return { album, tracks };
    }
  } catch {
    // Fall back to cached metadata and search-based resolution below.
  }

  if (cachedAlbum) {
    const query = [cachedAlbum.artist?.name, cachedAlbum.title].filter(Boolean).join(" ").trim();
    if (query) {
      const matches = await searchQobuzTracks(query, 50);
      const tracks = matches.filter((track) => track.album?.id === albumId);
      if (tracks.length > 0) {
        cacheAlbumTracks(albumId, tracks);
        return { album: cachedAlbum, tracks };
      }
    }
  }

  return {
    album: cachedAlbum,
    tracks: [],
  };
}

export async function getQobuzArtistById(artistId: number) {
  const cached = artistCache.get(artistId);
  if (cached) return cached;

  const searchResult = await searchQobuzArtists(String(artistId), 12);
  const matchedArtist = searchResult.find((artist) => artist.id === artistId) || null;
  if (!matchedArtist) {
    throw new Error("Qobuz artist not found");
  }

  return matchedArtist;
}

export async function getQobuzArtistAlbums(artistId: number) {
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
  const artist = await getQobuzArtistById(artistId).catch(() => null);
  if (!artist?.name) return [];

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

  if (collaborators.length > 0) {
    return dedupeArtists(collaborators).slice(0, limit);
  }

  const discoveryResults = await Promise.all(
    QOBUZ_DISCOVERY_QUERIES.slice(0, 3).map((query) => searchQobuzArtists(`${artist.name} ${query}`, 12).catch(() => [] as TidalArtist[])),
  );

  return dedupeArtists(
    discoveryResults
      .flat()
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
