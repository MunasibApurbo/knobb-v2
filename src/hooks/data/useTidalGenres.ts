import { BROWSE_GENRES, type BrowseGenreDefinition } from "@/lib/api/browseGenres";

export function useTidalGenres() {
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
