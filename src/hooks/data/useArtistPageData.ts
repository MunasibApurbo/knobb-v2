import { Dispatch, SetStateAction, useEffect, useLayoutEffect, useState } from "react";
import {
  fetchArtistGridArtistsForArtist,
  type ArtistGridArtist,
} from "@/lib/api/unreleasedArchiveApi";
import {
  filterAudioTracks,
  getTidalImageUrl,
  getArtistVideos,
  tidalTrackToAppTrack,
  TidalAlbum,
  TidalArtist,
  TidalTrack,
  getVideoPlaybackSource,
} from "@/lib/api/musicApi";
import {
  getQobuzArtistById,
  getQobuzArtistAlbums,
  getQobuzArtistPopularTracks,
  getQobuzRelatedArtists,
  qobuzTrackToAppTrack,
  searchQobuzArtists,
  searchQobuzTracks,
  getQobuzAlbumWithTracks,
} from "@/lib/api/qobuzCatalogApi";
import { Track } from "@/types/music";

export type RelatedArtist = {
  id: number | string;
  name: string;
  picture: string;
};

type UseArtistPageDataOptions = {
  artistName: string;
  includeRadio?: boolean;
  id?: string;
};

type UseArtistPageDataResult = {
  albums: TidalAlbum[];
  artist: TidalArtist | null;
  artistGridArchives: ArtistGridArtist[];
  artistVideos: Track[];
  bio: string;
  loading: boolean;
  radioLoading: boolean;
  radioTracks: Track[];
  relatedArtists: RelatedArtist[];
  setShowAllAlbums: Dispatch<SetStateAction<boolean>>;
  setShowAllRelated: Dispatch<SetStateAction<boolean>>;
  setShowAllRadio: Dispatch<SetStateAction<boolean>>;
  setShowAllSinglesAndEps: Dispatch<SetStateAction<boolean>>;
  setShowAllTracks: Dispatch<SetStateAction<boolean>>;
  showAllAlbums: boolean;
  showAllRelated: boolean;
  showAllRadio: boolean;
  showAllSinglesAndEps: boolean;
  showAllTracks: boolean;
  singlesAndEps: TidalAlbum[];
  topTracks: Track[];
  tracksLoading: boolean;
  albumsLoading: boolean;
};

type ArtistPageSnapshot = {
  albums: TidalAlbum[];
  artist: TidalArtist | null;
  artistGridArchives: ArtistGridArtist[];
  artistVideos: Track[];
  bio: string;
  radioTracks: Track[];
  relatedArtists: RelatedArtist[];
  singlesAndEps: TidalAlbum[];
  topTracks: Track[];
};

const ARTIST_PAGE_CACHE_VERSION = 7;
const RELATED_ARTIST_LIMIT = 96;

function getReleaseType(album: TidalAlbum): "ALBUM" | "EP" | "SINGLE" | "UNKNOWN" {
  if (album.type === "ALBUM" || album.type === "EP" || album.type === "SINGLE") {
    return album.type;
  }

  const trackCount = album.numberOfTracks || 0;
  if (trackCount <= 1) return "SINGLE";
  if (trackCount > 1 && trackCount <= 6) return "EP";
  if (trackCount > 6) return "ALBUM";

  const normalizedTitle = album.title.trim().toLowerCase();
  if (/\b(single)\b/.test(normalizedTitle)) return "SINGLE";
  if (/\b(ep)\b/.test(normalizedTitle)) return "EP";
  if (album.cover && album.cover !== "/placeholder.svg") return "ALBUM";
  return "UNKNOWN";
}

function albumBelongsToArtist(album: TidalAlbum, artistId: number, artistName?: string) {
  const normalizedArtistName = normalizeArtistName(artistName);
  return (
    album.artist?.id === artistId ||
    album.artists?.some((artist) => artist.id === artistId) ||
    Boolean(normalizedArtistName && (
      normalizeArtistName(album.artist?.name) === normalizedArtistName ||
      album.artists?.some((artist) => normalizeArtistName(artist.name) === normalizedArtistName)
    )) ||
    (!album.artist?.id && !album.artists?.length)
  );
}

function normalizeArtistPicture(value: string | null | undefined) {
  if (!value) return "";
  return /^https?:\/\//i.test(value) || value.startsWith("/") ? value : getTidalImageUrl(value, "320x320");
}

function partitionArtistReleases(releases: TidalAlbum[], artistId: number, artistName?: string) {
  const scoped = releases.filter((album) => albumBelongsToArtist(album, artistId, artistName));
  return {
    albums: scoped.filter((album) => getReleaseType(album) === "ALBUM"),
    singlesAndEps: scoped.filter((album) => {
      const type = getReleaseType(album);
      return type === "SINGLE" || type === "EP";
    }),
  };
}

function createEmptySnapshot(): ArtistPageSnapshot {
  return {
    albums: [],
    artist: null,
    artistGridArchives: [],
    artistVideos: [],
    bio: "",
    radioTracks: [],
    relatedArtists: [],
    singlesAndEps: [],
    topTracks: [],
  };
}

function getArtistPageRequestKey({ artistName, id }: UseArtistPageDataOptions) {
  const normalizedName = artistName.trim().toLowerCase();
  return id ? `v${ARTIST_PAGE_CACHE_VERSION}:id:${id}` : `v${ARTIST_PAGE_CACHE_VERSION}:name:${normalizedName}`;
}

function parseArtistId(id?: string) {
  const parsed = Number.parseInt((id || "").replace(/^(qobuz-|tidal-|ytm-)/, ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function getArtistIdSource(id?: string) {
  if (!id) return null;
  if (id.startsWith("qobuz-")) return "qobuz";
  if (id.startsWith("tidal-")) return "tidal";
  if (id.startsWith("ytm-")) return "youtube-music";
  return null;
}

function shouldUseDirectQobuzArtistLookup(id: string | undefined, artistName: string) {
  const source = getArtistIdSource(id);
  if (source === "qobuz") return true;
  if (source === "tidal" || source === "youtube-music") return false;
  return !artistName.trim();
}

function buildFallbackArtist(track: TidalTrack): TidalArtist {
  return {
    id: track.artist.id,
    name: track.artist.name,
    picture: track.artist.picture,
    popularity: 0,
    url: "",
  };
}

function normalizeArtistName(value: string | null | undefined) {
  return value?.trim().toLowerCase() || "";
}

function getCandidateArtistTracks({
  artistId,
  artistName,
  tracks,
}: {
  artistId: number | null;
  artistName: string;
  tracks: TidalTrack[];
}) {
  const normalizedArtistName = normalizeArtistName(artistName);
  return tracks
    .filter((track) => {
      if (
        artistId &&
        (
          track.artist?.id === artistId ||
          track.artists?.some((artist) => artist.id === artistId)
        )
      ) {
        return true;
      }

      if (!normalizedArtistName) return false;

      return (
        normalizeArtistName(track.artist?.name) === normalizedArtistName ||
        track.artists?.some((artist) => normalizeArtistName(artist.name) === normalizedArtistName)
      );
    })
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 25);
}

function dedupeTidalTracks(tracks: TidalTrack[]) {
  const seen = new Set<number>();
  const deduped: TidalTrack[] = [];

  for (const track of tracks) {
    if (!track?.id || seen.has(track.id)) continue;
    seen.add(track.id);
    deduped.push(track);
  }

  return deduped;
}

function dedupeTidalAlbums(albums: TidalAlbum[]) {
  const seen = new Set<number | string>();
  const deduped: TidalAlbum[] = [];

  for (const album of albums) {
    const key = album.sourceId || album.id;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(album);
  }

  return deduped;
}

function getArtistResultSource(artist: TidalArtist | null | undefined) {
  return (artist as { source?: string } | null | undefined)?.source;
}

async function loadArtistCatalogTracks(found: TidalArtist) {
  const releases = await getQobuzArtistAlbums(found.id).catch(() => [] as TidalAlbum[]);
  if (releases.length === 0) {
    return [] as TidalTrack[];
  }

  const collectedTracks: TidalTrack[] = [];
  const seenTrackIds = new Set<number>();

  for (let index = 0; index < releases.length; index += 3) {
    const releaseChunk = releases.slice(index, index + 3);
    const chunkResults = await Promise.all(
      releaseChunk.map(async (release) => {
        const result = await getQobuzAlbumWithTracks(release.id).catch(() => ({ album: null, tracks: [] as TidalTrack[] }));
        return result.tracks;
      }),
    );

    for (const tracks of chunkResults) {
      for (const track of tracks) {
        if (!track?.id || seenTrackIds.has(track.id)) continue;
        seenTrackIds.add(track.id);
        collectedTracks.push(track);
      }
    }
  }

  return collectedTracks;
}

async function loadArtistRadioTracks(found: TidalArtist, loadSeedTracks: () => Promise<TidalTrack[]>) {
  const catalogTracks = await loadArtistCatalogTracks(found);
  if (catalogTracks.length > 0) {
    return dedupeTidalTracks(catalogTracks).slice(0, 100);
  }

  const seedTracks = await loadSeedTracks();
  return dedupeTidalTracks(seedTracks).slice(0, 25);
}

async function resolveArtist({
  artistId,
  artistName,
  directArtistPromise,
}: {
  artistId: number | null;
  artistName: string;
  directArtistPromise: Promise<TidalArtist | null>;
}) {
  const normalizedArtistName = artistName.trim().toLowerCase();
  let found: TidalArtist | null = null;

  if (artistName) {
    const artists = await searchQobuzArtists(artistName, 12);
    found =
      artists.find((candidate) => candidate.name.trim().toLowerCase() === normalizedArtistName) ||
      artists.find((candidate) => candidate.id === artistId) ||
      artists[0] ||
      null;
  }

  if (!found) {
    found = await directArtistPromise;
  }

  if (!found && artistName) {
    const trackResults = await searchQobuzTracks(artistName, 5);
    if (trackResults.length > 0) {
      found = buildFallbackArtist(trackResults[0]);
    }
  }

  return found;
}

async function loadArtistTracks(found: TidalArtist, seededTracks?: TidalTrack[] | null) {
  const directTracks = seededTracks ?? (await getQobuzArtistPopularTracks(found.id, 25).catch(() => [] as TidalTrack[]));
  if (directTracks.length > 0) return directTracks;

  const fallbackTracks = await searchQobuzTracks(found.name, 50).catch(() => [] as TidalTrack[]);
  return fallbackTracks
    .filter((track) =>
      track.artist?.id === found.id ||
      track.artists?.some((artist) => artist.id === found.id),
    )
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 25);
}

const artistPageCache = new Map<string, ArtistPageSnapshot>();

const LOCAL_STORAGE_ARTIST_CACHE_KEY = "knobb:artist_cache:v2";
const MAX_LOCAL_STORAGE_ARTISTS = 20;

function loadArtistPageCache() {
  if (typeof window === "undefined" || !window.localStorage || typeof window.localStorage.getItem !== "function") return;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_ARTIST_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(([key, value]) => {
          artistPageCache.set(key, value);
        });
      }
    }
  } catch (e) {
    console.warn("Failed to load artist cache from localStorage", e);
  }
}

function persistArtistPageCache() {
  if (typeof window === "undefined" || !window.localStorage || typeof window.localStorage.setItem !== "function") return;
  try {
    const entries = Array.from(artistPageCache.entries()).slice(-MAX_LOCAL_STORAGE_ARTISTS);
    window.localStorage.setItem(LOCAL_STORAGE_ARTIST_CACHE_KEY, JSON.stringify(entries));
  } catch (e) {
    console.warn("Failed to persist artist cache to localStorage", e);
  }
}

loadArtistPageCache();

const artistRadioRequestCache = new Map<string, Promise<Track[]>>();

function updateArtistPageCache(requestKey: string, partial: Partial<ArtistPageSnapshot>) {
  artistPageCache.set(requestKey, {
    ...(artistPageCache.get(requestKey) ?? createEmptySnapshot()),
    ...partial,
  });
  persistArtistPageCache();
}

async function loadAndCacheArtistRadioTracks({
  requestKey,
  found,
  loadSeedTracks,
}: {
  requestKey: string;
  found: TidalArtist;
  loadSeedTracks: () => Promise<TidalTrack[]>;
}) {
  const cached = artistPageCache.get(requestKey) ?? createEmptySnapshot();
  if (cached.radioTracks.length > 0) {
    return cached.radioTracks;
  }

  const pending = artistRadioRequestCache.get(requestKey);
  if (pending) {
    return pending;
  }

  const radioPromise = (async () => {
    const radioSourceTracks = await loadArtistRadioTracks(found, loadSeedTracks);
    const appRadioTracks = filterAudioTracks(
      radioSourceTracks.map((track) => qobuzTrackToAppTrack(track)),
    );

    updateArtistPageCache(requestKey, {
      artist: found,
      radioTracks: appRadioTracks,
    });

    return appRadioTracks;
  })();

  artistRadioRequestCache.set(requestKey, radioPromise);

  try {
    return await radioPromise;
  } finally {
    artistRadioRequestCache.delete(requestKey);
  }
}

export function useArtistPageData({ artistName, includeRadio = true, id }: UseArtistPageDataOptions): UseArtistPageDataResult {
  const requestKey = getArtistPageRequestKey({ artistName, id });
  const initialSnapshot = artistPageCache.get(requestKey) ?? createEmptySnapshot();
  const hasInitialTopTracks = initialSnapshot.topTracks.length > 0;
  const hasInitialRadioTracks = initialSnapshot.radioTracks.length > 0;
  const hasInitialArtistGridArchives = initialSnapshot.artistGridArchives.length > 0;
  const [artist, setArtist] = useState<TidalArtist | null>(() => initialSnapshot.artist);
  const [artistGridArchives, setArtistGridArchives] = useState<ArtistGridArtist[]>(() => initialSnapshot.artistGridArchives);
  const [artistVideos, setArtistVideos] = useState<Track[]>(() => []);
  const [topTracks, setTopTracks] = useState<Track[]>(() => initialSnapshot.topTracks);
  const [radioTracks, setRadioTracks] = useState<Track[]>(() => initialSnapshot.radioTracks);
  const [albums, setAlbums] = useState<TidalAlbum[]>(() => initialSnapshot.albums);
  const [singlesAndEps, setSinglesAndEps] = useState<TidalAlbum[]>(() => initialSnapshot.singlesAndEps);
  const [relatedArtists, setRelatedArtists] = useState<RelatedArtist[]>(() => initialSnapshot.relatedArtists);
  const [bio, setBio] = useState(() => initialSnapshot.bio);
  const [loading, setLoading] = useState(() => !initialSnapshot.artist && !initialSnapshot.topTracks.length);
  const [tracksLoading, setTracksLoading] = useState(() => !initialSnapshot.topTracks.length);
  const [radioLoading, setRadioLoading] = useState(() => includeRadio && !initialSnapshot.radioTracks.length);
  const [albumsLoading, setAlbumsLoading] = useState(() => !initialSnapshot.albums.length);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [showAllRadio, setShowAllRadio] = useState(false);
  const [showAllRelated, setShowAllRelated] = useState(false);
  const [showAllAlbums, setShowAllAlbums] = useState(false);
  const [showAllSinglesAndEps, setShowAllSinglesAndEps] = useState(false);
  useLayoutEffect(() => {
    const cached = artistPageCache.get(requestKey) ?? createEmptySnapshot();

    setArtist(cached.artist);
    setArtistGridArchives(cached.artistGridArchives);
    setArtistVideos([]);
    setTopTracks(cached.topTracks);
    setRadioTracks(cached.radioTracks);
    setAlbums(cached.albums);
    setSinglesAndEps(cached.singlesAndEps);
    setRelatedArtists(cached.relatedArtists);
    setBio(cached.bio);
    setLoading(!cached.artist && !cached.topTracks.length);
    setTracksLoading(!cached.topTracks.length);
    setRadioLoading(includeRadio && !cached.radioTracks.length);
    setAlbumsLoading(!cached.albums.length);
    setShowAllTracks(false);
    setShowAllRadio(false);
    setShowAllAlbums(false);
    setShowAllSinglesAndEps(false);
    setShowAllRelated(false);
  }, [includeRadio, requestKey]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const artistId = parseArtistId(id);
        const searchFallbackTracksPromise = artistName
          ? searchQobuzTracks(artistName, 50).catch(() => [] as TidalTrack[])
          : Promise.resolve([] as TidalTrack[]);
        const directArtistPromise = artistId && shouldUseDirectQobuzArtistLookup(id, artistName)
          ? getQobuzArtistById(artistId).catch(() => null)
          : Promise.resolve<TidalArtist | null>(null);

        const found = await resolveArtist({
          artistId,
          artistName,
          directArtistPromise,
        });
        if (cancelled) return;

        if (!found) {
          setLoading(false);
          setTracksLoading(false);
          setRadioLoading(false);
          return;
        }
        const foundSource = getArtistResultSource(found);

        // 1. Instantly set artist identity & bio to render Hero header immediately!
        setArtist(found);
        setBio(found.bio || "");
        setLoading(false);

        // Fetch direct popular tracks, fallback from search if empty
        const tracksPromise = foundSource === "tidal"
          ? searchFallbackTracksPromise.then((fallbackTracks) =>
              getCandidateArtistTracks({
                artistId: found.id,
                artistName: found.name,
                tracks: fallbackTracks,
              }),
            )
          : getQobuzArtistPopularTracks(found.id, 25)
              .catch(() => [] as TidalTrack[])
              .then((directTracks) => {
                if (directTracks.length > 0) return directTracks;
                return searchFallbackTracksPromise.then((fallbackTracks) =>
                  fallbackTracks
                    .filter((track) =>
                      track.artist?.id === found.id ||
                      track.artists?.some((artist) => artist.id === found.id),
                    )
                    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
                    .slice(0, 25),
                );
              });

        const tracks = await tracksPromise;
        if (cancelled) return;

        const appTracks = filterAudioTracks(tracks.map((track) => qobuzTrackToAppTrack(track)));

        // 2. Instantly set popular tracks to clear their skeletons!
        setTopTracks(appTracks);
        setTracksLoading(false);

        // 3. Initiate secondary parallel lookups & apply state progressively!
        const archivesPromise = fetchArtistGridArtistsForArtist(found.name || artistName).catch(() => [] as ArtistGridArtist[]);
        const albumsPromise = foundSource === "tidal"
          ? searchFallbackTracksPromise.then((fallbackTracks) =>
              dedupeTidalAlbums(
                getCandidateArtistTracks({
                  artistId: found.id,
                  artistName: found.name,
                  tracks: fallbackTracks,
                })
                  .map((track) => track.album)
                  .filter((album): album is TidalAlbum => Boolean(album?.id)),
              ),
            )
          : getQobuzArtistAlbums(found.id).catch(() => [] as TidalAlbum[]);
        const relatedPromise = getQobuzRelatedArtists(found.id, RELATED_ARTIST_LIMIT).catch(() => [] as TidalArtist[]);
        const radioPromise = includeRadio
          ? loadAndCacheArtistRadioTracks({
              requestKey,
              found,
              loadSeedTracks: async () => tracks,
            }).catch(() => [] as Track[])
          : Promise.resolve([] as Track[]);
        const videosPromise = getArtistVideos(found.name, 10)
          .then((tidalVideos) => {
            const mapped = tidalVideos
              .map((video) => tidalTrackToAppTrack(video))
              .filter((track) => track.isVideo === true);
            
            if (mapped.length > 0) {
              const firstVideoId = typeof mapped[0].id === 'string'
                ? Number(mapped[0].id.replace(/^(tidal-|qobuz-|ytm-)/, ""))
                : mapped[0].id;
              if (!Number.isNaN(firstVideoId) && firstVideoId > 0) {
                getVideoPlaybackSource(firstVideoId).catch(() => undefined);
              }
            }
            return mapped;
          })
          .catch(() => [] as Track[]);

        void archivesPromise.then((archives) => {
          if (cancelled) return;
          setArtistGridArchives(archives);
        });

        void albumsPromise.then((allAlbumsList) => {
          if (cancelled) return;
          const { albums: mainAlbums, singlesAndEps: releaseSinglesAndEps } = partitionArtistReleases(
            allAlbumsList,
            found.id,
            found.name,
          );
          setAlbums(mainAlbums);
          setSinglesAndEps(releaseSinglesAndEps);
          setAlbumsLoading(false);
        }).catch(() => {
          if (cancelled) return;
          setAlbumsLoading(false);
        });

        void relatedPromise.then((similarArtists) => {
          if (cancelled) return;
          const relatedFromApi = similarArtists
            .filter((related) => related.id !== found.id && related.name !== found.name)
            .map((related) => ({
              id: related.id,
              name: related.name,
              picture: normalizeArtistPicture(related.picture),
            }))
            .slice(0, RELATED_ARTIST_LIMIT);

          const relatedMap = new Map<string, RelatedArtist>();
          const relatedNames = new Set<string>();
          const addRelatedArtist = (candidate: RelatedArtist) => {
            const key = String(candidate.id).toLowerCase();
            const nameKey = candidate.name.trim().toLowerCase();
            if (!key || !nameKey || key === String(found.id).toLowerCase() || nameKey === found.name.trim().toLowerCase()) {
              return;
            }
            if (relatedMap.has(key) || relatedNames.has(nameKey)) return;
            relatedMap.set(key, candidate);
            relatedNames.add(nameKey);
          };

          relatedFromApi.forEach(addRelatedArtist);

          for (const track of tracks) {
            if (!track.artists) continue;
            for (const collaborator of track.artists) {
              addRelatedArtist({
                id: collaborator.id,
                name: collaborator.name,
                picture: normalizeArtistPicture((collaborator as { picture?: string | null }).picture),
              });
            }
          }

          setRelatedArtists(Array.from(relatedMap.values()).slice(0, RELATED_ARTIST_LIMIT));
        });

        void radioPromise.then((appRadioTracks) => {
          if (cancelled) return;
          setRadioTracks(appRadioTracks);
          setRadioLoading(false);
        });

        void videosPromise.then((vids) => {
          if (cancelled) return;
          setArtistVideos(vids);
        });

        // 4. Once ALL parallel promises resolve, cache the consolidated snapshot!
        void Promise.all([archivesPromise, albumsPromise, relatedPromise, radioPromise, videosPromise]).then(
          ([archives, allAlbumsList, similarArtists, appRadioTracks, appVideos]) => {
            if (cancelled) return;

            const { albums: mainAlbums, singlesAndEps: releaseSinglesAndEps } = partitionArtistReleases(
              allAlbumsList,
              found.id,
              found.name,
            );

            const relatedFromApi = similarArtists
              .filter((related) => related.id !== found.id && related.name !== found.name)
              .map((related) => ({
                id: related.id,
                name: related.name,
                picture: normalizeArtistPicture(related.picture),
              }))
              .slice(0, RELATED_ARTIST_LIMIT);

            const relatedMap = new Map<string, RelatedArtist>();
            const relatedNames = new Set<string>();
            const addRelatedArtist = (candidate: RelatedArtist) => {
              const key = String(candidate.id).toLowerCase();
              const nameKey = candidate.name.trim().toLowerCase();
              if (!key || !nameKey || key === String(found.id).toLowerCase() || nameKey === found.name.trim().toLowerCase()) {
                return;
              }
              if (relatedMap.has(key) || relatedNames.has(nameKey)) return;
              relatedMap.set(key, candidate);
              relatedNames.add(nameKey);
            };

            relatedFromApi.forEach(addRelatedArtist);

            for (const track of tracks) {
              if (!track.artists) continue;
              for (const collaborator of track.artists) {
                addRelatedArtist({
                  id: collaborator.id,
                  name: collaborator.name,
                  picture: normalizeArtistPicture((collaborator as { picture?: string | null }).picture),
                });
              }
            }

            const resolvedRelatedArtists = Array.from(relatedMap.values()).slice(0, RELATED_ARTIST_LIMIT);

            artistPageCache.set(requestKey, {
              albums: mainAlbums,
              artist: found,
              artistGridArchives: archives,
              artistVideos: appVideos,
              bio: found.bio || "",
              radioTracks: appRadioTracks,
              relatedArtists: resolvedRelatedArtists,
              singlesAndEps: releaseSinglesAndEps,
              topTracks: appTracks,
            });
            persistArtistPageCache();
          }
        );
      } catch (e) {
        console.error("Failed to load artist:", e);
        if (!cancelled) {
          setLoading(false);
          setTracksLoading(false);
          setRadioLoading(false);
          setAlbumsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [artistName, hasInitialArtistGridArchives, hasInitialRadioTracks, hasInitialTopTracks, id, includeRadio, requestKey]);

  return {
    albums,
    artist,
    artistGridArchives,
    artistVideos,
    bio,
    loading,
    radioLoading,
    radioTracks,
    relatedArtists,
    setShowAllAlbums,
    setShowAllRelated,
    setShowAllRadio,
    setShowAllSinglesAndEps,
    setShowAllTracks,
    showAllAlbums,
    showAllRelated,
    showAllRadio,
    showAllSinglesAndEps,
    showAllTracks,
    singlesAndEps,
    topTracks,
    tracksLoading,
    albumsLoading,
  };
}

const inflightArtistPreloads = new Set<string>();

export async function preloadArtistData(artistName: string, id?: string) {
  const requestKey = getArtistPageRequestKey({ artistName, id });
  if (artistPageCache.has(requestKey) || inflightArtistPreloads.has(requestKey)) {
    return;
  }

  inflightArtistPreloads.add(requestKey);

  try {
    const artistId = parseArtistId(id);
    const searchFallbackTracksPromise = artistName
      ? searchQobuzTracks(artistName, 50).catch(() => [] as TidalTrack[])
      : Promise.resolve([] as TidalTrack[]);
    const directArtistPromise = artistId && shouldUseDirectQobuzArtistLookup(id, artistName)
      ? getQobuzArtistById(artistId).catch(() => null)
      : Promise.resolve<TidalArtist | null>(null);

    const found = await resolveArtist({
      artistId,
      artistName,
      directArtistPromise,
    });

    if (!found) {
      inflightArtistPreloads.delete(requestKey);
      return;
    }

    const foundSource = getArtistResultSource(found);
    const tracks = foundSource === "tidal"
      ? await searchFallbackTracksPromise.then((fallbackTracks) =>
          getCandidateArtistTracks({
            artistId: found.id,
            artistName: found.name,
            tracks: fallbackTracks,
          }),
        )
      : await getQobuzArtistPopularTracks(found.id, 25)
          .catch(() => [] as TidalTrack[])
          .then((directTracks) => {
            if (directTracks.length > 0) return directTracks;
            return searchFallbackTracksPromise.then((fallbackTracks) =>
              fallbackTracks
                .filter((track) =>
                  track.artist?.id === found.id ||
                  track.artists?.some((artist) => artist.id === found.id),
                )
                .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
                .slice(0, 25),
            );
          });

    const appTracks = filterAudioTracks(tracks.map((track) => qobuzTrackToAppTrack(track)));

    const videosPromise = getArtistVideos(found.name, 10)
      .then((tidalVideos) => {
        const mapped = tidalVideos
          .map((video) => tidalTrackToAppTrack(video))
          .filter((track) => track.isVideo === true);
        
        if (mapped.length > 0) {
          const firstVideoId = typeof mapped[0].id === 'string'
            ? Number(mapped[0].id.replace(/^(tidal-|qobuz-|ytm-)/, ""))
            : mapped[0].id;
          if (!Number.isNaN(firstVideoId) && firstVideoId > 0) {
            getVideoPlaybackSource(firstVideoId).catch(() => undefined);
          }
        }
        return mapped;
      })
      .catch(() => [] as Track[]);

    const archivesPromise = fetchArtistGridArtistsForArtist(found.name || artistName).catch(() => [] as ArtistGridArtist[]);
    const albumsPromise = foundSource === "tidal"
      ? searchFallbackTracksPromise.then((fallbackTracks) =>
          dedupeTidalAlbums(
            getCandidateArtistTracks({
              artistId: found.id,
              artistName: found.name,
              tracks: fallbackTracks,
            })
              .map((track) => track.album)
              .filter((album): album is TidalAlbum => Boolean(album?.id)),
          ),
        )
      : getQobuzArtistAlbums(found.id).catch(() => [] as TidalAlbum[]);
    const secondaryPromise = Promise.all([
      albumsPromise,
      getQobuzRelatedArtists(found.id, RELATED_ARTIST_LIMIT).catch(() => [] as TidalArtist[]),
      videosPromise,
    ]);

    const [archives, [allAlbumsList, similarArtists, appVideos]] = await Promise.all([
      archivesPromise,
      secondaryPromise,
    ]);

    const { albums: mainAlbums, singlesAndEps: releaseSinglesAndEps } = partitionArtistReleases(
      allAlbumsList,
      found.id,
      found.name,
    );

    const relatedFromApi = similarArtists
      .filter((related) => related.id !== found.id && related.name !== found.name)
      .map((related) => ({
        id: related.id,
        name: related.name,
        picture: normalizeArtistPicture(related.picture),
      }))
      .slice(0, RELATED_ARTIST_LIMIT);

    const relatedMap = new Map<string, RelatedArtist>();
    const relatedNames = new Set<string>();
    const addRelatedArtist = (candidate: RelatedArtist) => {
      const key = String(candidate.id).toLowerCase();
      const nameKey = candidate.name.trim().toLowerCase();
      if (!key || !nameKey || key === String(found.id).toLowerCase() || nameKey === found.name.trim().toLowerCase()) {
        return;
      }
      if (relatedMap.has(key) || relatedNames.has(nameKey)) return;
      relatedMap.set(key, candidate);
      relatedNames.add(nameKey);
    };

    relatedFromApi.forEach(addRelatedArtist);

    for (const track of tracks) {
      if (!track.artists) continue;
      for (const collaborator of track.artists) {
        addRelatedArtist({
          id: collaborator.id,
          name: collaborator.name,
          picture: normalizeArtistPicture((collaborator as { picture?: string | null }).picture),
        });
      }
    }

    const resolvedRelatedArtists = Array.from(relatedMap.values()).slice(0, RELATED_ARTIST_LIMIT);

    const radioSourceTracks = await loadArtistRadioTracks(found, async () => tracks).catch(() => [] as TidalTrack[]);
    const appRadioTracks = filterAudioTracks(
      radioSourceTracks.map((track) => qobuzTrackToAppTrack(track)),
    );

    artistPageCache.set(requestKey, {
      albums: mainAlbums,
      artist: found,
      artistGridArchives: archives,
      artistVideos: appVideos,
      bio: found.bio || "",
      radioTracks: appRadioTracks,
      relatedArtists: resolvedRelatedArtists,
      singlesAndEps: releaseSinglesAndEps,
      topTracks: appTracks,
    });
    persistArtistPageCache();
  } catch (e) {
    console.error("Failed to preload artist page:", e);
  } finally {
    inflightArtistPreloads.delete(requestKey);
  }
}
