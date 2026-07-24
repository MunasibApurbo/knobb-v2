import {
  qobuzTrackToAppTrack,
  searchQobuzAlbums,
  searchQobuzArtists,
  searchQobuzPlaylists,
  searchQobuzTracks,
} from "@/lib/api/qobuzCatalogApi";
import type { TidalArtist, TidalPlaylist } from "@/lib/api/musicApiTypes";
import type { LibrarySource } from "@/lib/utils/librarySources";

function normalizeQuery(value: string) {
  return value.trim();
}

function normalizeSearchableText(value: string | null | undefined) {
  return (value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, " ")
    .trim();
}

function tokenizeSearchableText(value: string | null | undefined) {
  return normalizeSearchableText(value).split(" ").filter(Boolean);
}

const DERIVATIVE_PROFILE_MARKERS = new Set([
  "cover",
  "fan",
  "fans",
  "tribute",
  "karaoke",
]);

const DERIVATIVE_TRACK_PATTERN = /\b(?:originally performed by|karaoke|tribute|cover version|made famous by|in the style of|version karaok[eé]|original karaoke)\b/i;
const COLLABORATION_CONNECTOR_PATTERN = /(?:,|&|\+|\/|\b(?:and|feat|featuring|ft|with|x|vs)\b)/i;
const SEARCH_TOKEN_ALIASES: Record<string, string> = {
  charlie: "charli",
};

function levenshteinDistance(left: string, right: string) {
  if (left === right) return 0;
  if (!left) return right.length;
  if (!right) return left.length;

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = Array(right.length + 1).fill(0);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    current[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        current[rightIndex - 1] + 1,
        previous[rightIndex - 1] + substitutionCost,
      );
    }
    for (let index = 0; index < previous.length; index += 1) {
      previous[index] = current[index];
    }
  }

  return previous[right.length];
}

function tokensAreClose(queryToken: string, candidateToken: string) {
  if (queryToken === candidateToken) return true;
  if (SEARCH_TOKEN_ALIASES[queryToken] === candidateToken) return true;
  if (queryToken.length >= 5 && candidateToken.length >= 5) {
    return levenshteinDistance(queryToken, candidateToken) <= 1;
  }
  return false;
}

function containsAllQueryTokens(queryTokens: string[], candidateTokens: string[]) {
  return queryTokens.every((queryToken) =>
    candidateTokens.some((candidateToken) => tokensAreClose(queryToken, candidateToken)),
  );
}

function removeQueryTokens(candidateTokens: string[], queryTokens: string[]) {
  const remaining = [...candidateTokens];

  for (const queryToken of queryTokens) {
    const index = remaining.findIndex((candidateToken) => tokensAreClose(queryToken, candidateToken));
    if (index >= 0) {
      remaining.splice(index, 1);
    }
  }

  return remaining;
}

function isFuzzyExactMatch(query: string, candidate: string) {
  const queryTokens = tokenizeSearchableText(query);
  const candidateTokens = tokenizeSearchableText(candidate);
  return queryTokens.length > 0 &&
    queryTokens.length === candidateTokens.length &&
    containsAllQueryTokens(queryTokens, candidateTokens);
}

function buildQueryVariants(query: string) {
  const variants = [query];
  const tokens = query.split(/\s+/).filter(Boolean);
  const aliasedTokens = tokens.map((token) => {
    const normalized = normalizeSearchableText(token);
    return SEARCH_TOKEN_ALIASES[normalized] || token;
  });
  const aliasedQuery = aliasedTokens.join(" ").trim();

  if (aliasedQuery && normalizeSearchableText(aliasedQuery) !== normalizeSearchableText(query)) {
    variants.push(aliasedQuery);
  }

  return variants.slice(0, 2);
}

function scoreText(query: string, candidate: string) {
  if (!query || !candidate) return 0;
  if (candidate === query) return 180;
  if (isFuzzyExactMatch(query, candidate)) return 170;
  if (candidate.startsWith(query)) return 140;
  if (candidate.includes(query)) return 110;

  const queryTokens = query.split(" ").filter(Boolean);
  const candidateTokens = candidate.split(" ").filter(Boolean);
  let score = 0;
  for (const token of queryTokens) {
    if (candidate.startsWith(token)) score += 26;
    else if (candidate.includes(token)) score += 15;
    else if (candidateTokens.some((candidateToken) => tokensAreClose(token, candidateToken))) score += 24;
  }

  return score - Math.max(0, candidate.length - query.length) * 0.03;
}

function shouldExcludeArtistFromProfiles(query: string, artist: TidalArtist) {
  const normalizedName = normalizeSearchableText(artist.name);
  if (!normalizedName || normalizedName === query || isFuzzyExactMatch(query, normalizedName)) {
    return false;
  }

  const candidateTokens = tokenizeSearchableText(artist.name);
  if (candidateTokens.some((token) => DERIVATIVE_PROFILE_MARKERS.has(token))) {
    return true;
  }

  const queryTokens = tokenizeSearchableText(query);
  if (queryTokens.length < 2 || !containsAllQueryTokens(queryTokens, candidateTokens)) {
    return false;
  }

  const remainingTokens = removeQueryTokens(candidateTokens, queryTokens);
  if (remainingTokens.length === 0) {
    return false;
  }

  return COLLABORATION_CONNECTOR_PATTERN.test(artist.name) || remainingTokens.length > 0;
}

function scoreArtistResult(query: string, artist: { name: string; imageUrl?: string }) {
  const nameScore = scoreText(query, normalizeSearchableText(artist.name));
  const exactBonus = isFuzzyExactMatch(query, artist.name) ? 260 : 0;
  const imageBonus = artist.imageUrl && artist.imageUrl !== "/placeholder.svg" ? 12 : 0;
  return nameScore + exactBonus + imageBonus;
}

function isDerivativeTrack(track: { title: string; artist: string; album?: string }) {
  return DERIVATIVE_TRACK_PATTERN.test(track.title) ||
    DERIVATIVE_TRACK_PATTERN.test(track.album || "") ||
    DERIVATIVE_TRACK_PATTERN.test(track.artist);
}

function scoreTrackResult(query: string, track: ReturnType<typeof qobuzTrackToAppTrack>, artistIntent: boolean) {
  const titleScore = scoreText(query, normalizeSearchableText(track.title));
  const artistScore = scoreText(query, normalizeSearchableText(track.artist));
  const albumScore = scoreText(query, normalizeSearchableText(track.album));
  const fuzzyArtistMatch = isFuzzyExactMatch(query, track.artist);
  const exactTitleOnly = isFuzzyExactMatch(query, track.title) && artistScore < 80;
  const derivativePenalty = isDerivativeTrack(track) ? 320 : 0;
  const titleOnlyPenalty = artistIntent && exactTitleOnly ? 180 : 0;
  const unavailablePenalty = track.isUnavailable ? 80 : 0;

  return (
    titleScore * 1.15 +
    artistScore * 3.1 +
    albumScore * 0.45 +
    (fuzzyArtistMatch ? 260 : 0) -
    derivativePenalty -
    titleOnlyPenalty -
    unavailablePenalty
  );
}

function scoreAlbumResult(
  query: string,
  album: { title: string; artist: string; coverUrl?: string },
  artistIntent: boolean,
) {
  const titleScore = scoreText(query, normalizeSearchableText(album.title));
  const artistScore = scoreText(query, normalizeSearchableText(album.artist));
  const fuzzyArtistMatch = isFuzzyExactMatch(query, album.artist);
  const exactTitleOnly = isFuzzyExactMatch(query, album.title) && artistScore < 80;
  const titleOnlyPenalty = artistIntent && exactTitleOnly ? 210 : 0;
  const imageBonus = album.coverUrl && album.coverUrl !== "/placeholder.svg" ? 6 : 0;

  return (
    titleScore * 1.1 +
    artistScore * 2.65 +
    (fuzzyArtistMatch ? 220 : 0) +
    imageBonus -
    titleOnlyPenalty
  );
}

function dedupe<T>(items: T[], keyFn: (item: T) => string) {
  const map = new Map<string, T>();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, item);
  }
  return Array.from(map.values());
}

function artistImageUrl(artist: TidalArtist) {
  return artist.picture || "/placeholder.svg";
}

function playlistImageUrl(playlist: TidalPlaylist) {
  return playlist.squareImage || playlist.image || "/placeholder.svg";
}

function getCatalogSource(item: { source?: string } | null | undefined): LibrarySource {
  return item?.source === "tidal" || item?.source === "qobuz" || item?.source === "youtube-music"
    ? item.source
    : "qobuz";
}

export async function searchQobuzReference(query: string) {
  const trimmed = normalizeQuery(query);
  if (!trimmed) {
    return { tracks: [], videos: [], artists: [], albums: [], playlists: [] };
  }

  const normalizedQuery = normalizeSearchableText(trimmed);
  const queryVariants = buildQueryVariants(trimmed);
  const [tracksByQuery, artistsByQuery, albumsByQuery, playlistsByQuery] = await Promise.all([
    Promise.all(queryVariants.map((searchQuery) => searchQobuzTracks(searchQuery, 30).catch(() => []))),
    Promise.all(queryVariants.map((searchQuery) => searchQobuzArtists(searchQuery, 16).catch(() => []))),
    Promise.all(queryVariants.map((searchQuery) => searchQobuzAlbums(searchQuery, 15).catch(() => []))),
    Promise.all(queryVariants.map((searchQuery) => searchQobuzPlaylists(searchQuery, 12).catch(() => []))),
  ]);
  const tracks = tracksByQuery.flat();
  const artists = artistsByQuery.flat();
  const albums = albumsByQuery.flat();
  const playlists = playlistsByQuery.flat();
  const rankedArtists = dedupe(artists, (artist) => String(artist.id))
    .filter((artist) => !shouldExcludeArtistFromProfiles(normalizedQuery, artist))
    .map((artist) => ({
      id: artist.id,
      name: artist.name,
      imageUrl: artistImageUrl(artist),
      source: getCatalogSource(artist),
    }))
    .sort((left, right) => scoreArtistResult(normalizedQuery, right) - scoreArtistResult(normalizedQuery, left))
    .slice(0, 16);
  const artistIntent = rankedArtists.some((artist) => scoreArtistResult(normalizedQuery, artist) >= 180);

  return {
    tracks: dedupe(tracks, (track) => String(track.id))
      .map((track) => qobuzTrackToAppTrack(track))
      .sort((left, right) => scoreTrackResult(normalizedQuery, right, artistIntent) - scoreTrackResult(normalizedQuery, left, artistIntent))
      .slice(0, 30),
    videos: [],
    artists: rankedArtists,
    albums: dedupe(albums, (album) => String(album.id))
      .map((album) => ({
        id: album.sourceId || album.id,
        title: album.title,
        artist: album.artist?.name || album.artists?.map((artist) => artist.name).join(", ") || "Unknown Artist",
        coverUrl: album.cover || "/placeholder.svg",
        releaseDate: album.releaseDate,
        source: getCatalogSource(album),
      }))
      .sort((left, right) => scoreAlbumResult(normalizedQuery, right, artistIntent) - scoreAlbumResult(normalizedQuery, left, artistIntent))
      .slice(0, 15),
    playlists: dedupe(playlists, (playlist) => String(playlist.uuid))
      .map((playlist) => ({
        id: playlist.uuid,
        title: playlist.title,
        description: playlist.description || "",
        trackCount: playlist.numberOfTracks || 0,
        coverUrl: playlistImageUrl(playlist),
        source: getCatalogSource(playlist),
      }))
      .sort((left, right) => {
        const leftScore =
          scoreText(normalizedQuery, normalizeSearchableText(left.title)) * 1.5 +
          scoreText(normalizedQuery, normalizeSearchableText(left.description)) * 0.35;
        const rightScore =
          scoreText(normalizedQuery, normalizeSearchableText(right.title)) * 1.5 +
          scoreText(normalizedQuery, normalizeSearchableText(right.description)) * 0.35;

        return rightScore - leftScore;
      })
      .slice(0, 12),
  };
}
