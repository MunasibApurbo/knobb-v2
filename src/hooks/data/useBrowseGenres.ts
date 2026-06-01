import { BROWSE_GENRES, type BrowseGenreDefinition } from "@/lib/api/browseGenres";

export function useBrowseGenres() {
  return {
    genres: BROWSE_GENRES.map((genre) => ({
      hasAlbums: true,
      hasArtists: true,
      hasTracks: true,
      ...genre,
    })) as BrowseGenreDefinition[],
    loaded: true,
    error: false,
    usingLiveGenres: false,
  };
}

function normalizeGenreToken(value: string | null | undefined) {
  return (value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "");
}

export function findBrowseGenreByToken(
  genres: BrowseGenreDefinition[],
  token: string | null | undefined,
) {
  const normalizedToken = normalizeGenreToken(token);
  if (!normalizedToken) return null;

  return (
    genres.find((genre) => normalizeGenreToken(genre.id) === normalizedToken) ||
    genres.find((genre) => normalizeGenreToken(genre.apiPath) === normalizedToken) ||
    genres.find((genre) => normalizeGenreToken(genre.label) === normalizedToken) ||
    null
  );
}
