import { useEffect, useMemo, useState } from "react";

import type { HomeAlbum, HomeArtist } from "@/hooks/data/useHomeFeeds";
import {
  getTidalImageUrl,
  TidalAlbum,
  TidalArtist,
  TidalPlaylist,
} from "@/lib/api/musicApi";
import {
  getQobuzAlbumWithTracks,
  searchQobuzAlbums,
  searchQobuzArtists,
  searchQobuzPlaylists,
  searchQobuzTracks,
  qobuzTrackToAppTrack,
} from "@/lib/api/qobuzCatalogApi";
import { BROWSE_GENRES } from "@/lib/api/browseGenres";
import { fetchEditorsPicks } from "@/lib/api/editorsPicks";
import type { Track } from "@/types/music";

type BrowseGenre = {
  id: string;
  label: string;
  query: string;
};

export type BrowseHotNewSection =
  | {
      id: string;
      title: string;
      type: "genres";
      items: BrowseGenre[];
      source: "tidal-api" | "monochrome" | "recommendations";
    }
  | {
      id: string;
      title: string;
      type: "playlists";
      items: HomePlaylist[];
      source: "tidal-api" | "monochrome" | "recommendations";
    }
  | {
      id: string;
      title: string;
      type: "albums";
      items: HomeAlbum[];
      source: "tidal-api" | "monochrome" | "recommendations";
    }
  | {
      id: string;
      title: string;
      type: "artists";
      items: HomeArtist[];
      source: "tidal-api" | "monochrome" | "recommendations";
    }
  | {
      id: string;
      title: string;
      type: "tracks";
      items: Track[];
      source: "tidal-api" | "monochrome" | "recommendations";
    }
  | {
      id: string;
      title: string;
      type: "videos";
      items: Track[];
      source: "tidal-api" | "monochrome" | "recommendations";
};

export type HomePlaylist = {
  id: number | string;
  title: string;
  description: string;
  trackCount: number;
  coverUrl: string;
  source?: "qobuz" | "youtube-music";
};

type UseBrowseHotNewOptions = {
  baseLoaded: boolean;
  newReleases: HomeAlbum[];
  recommendedAlbums: HomeAlbum[];
  recommendedArtists: HomeArtist[];
  recommendedTracks: Track[];
  recentTracks: Track[];
};

const DISCOVERY_SECTION_DEFINITIONS: Array<{
  id: string;
  title: string;
  query: string;
  type: "albums" | "artists" | "tracks" | "playlists";
}> = [
  { id: "catalog-pop-radar", title: "Pop Radar", query: "pop hits 2026", type: "albums" },
  { id: "catalog-indie-now", title: "Indie Now", query: "indie alternative essentials", type: "albums" },
  { id: "catalog-global-pulse", title: "Global Pulse", query: "global music hits", type: "tracks" },
  { id: "catalog-electronic-radar", title: "Electronic Radar", query: "dance electronic club hits", type: "artists" },
  { id: "catalog-qobuz-playlists", title: "Qobuz Playlists", query: "qobuz top 20", type: "playlists" },
  { id: "catalog-hi-res-curated", title: "Hi-Res Curated", query: "hi-res masters", type: "playlists" },
];

function dedupeTracks(tracks: Track[]) {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    const key = track.id || `fallback:${track.title}:${track.artist}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function loadNewReleaseTracks(albums: HomeAlbum[]) {
  const selected = albums.slice(0, 12);
  const settled = await Promise.allSettled(
    selected.map(async (album) => {
      const result = await getQobuzAlbumWithTracks(album.id);
      return result.tracks.slice(0, 4).map((track) => qobuzTrackToAppTrack(track));
    }),
  );

  const tracks = settled
    .flatMap((entry) => (entry.status === "fulfilled" ? entry.value : []))
    .filter((track) => !track.isVideo);

  return dedupeTracks(tracks).slice(0, 36);
}

function createQuickSections({
  baseLoaded,
  editorsPicks,
  newReleases,
  recommendedAlbums,
  recommendedArtists,
  recommendedTracks,
  recentTracks,
}: UseBrowseHotNewOptions & { editorsPicks: HomeAlbum[] }) {
  const sections: BrowseHotNewSection[] = [];

  if (editorsPicks.length > 0) {
    sections.push({
      id: "editors-picks",
      title: "Editor's Picks",
      type: "albums",
      items: editorsPicks,
      source: "monochrome",
    });
  }

  if (baseLoaded && newReleases.length > 0) {
    sections.push({
      id: "new-albums",
      title: "New Albums",
      type: "albums",
      items: newReleases,
      source: "recommendations",
    });
  }

  if (baseLoaded && recommendedAlbums.length > 0) {
    sections.push({
      id: "trending-albums",
      title: "Trending Albums",
      type: "albums",
      items: recommendedAlbums,
      source: "recommendations",
    });
  }

  if (baseLoaded && recommendedArtists.length > 0) {
    sections.push({
      id: "recommended-artists",
      title: "Recommended Artists",
      type: "artists",
      items: recommendedArtists,
      source: "recommendations",
    });
  }

  if (baseLoaded && recommendedTracks.length > 0) {
    sections.push({
      id: "trending-tracks",
      title: "Trending Tracks",
      type: "tracks",
      items: recommendedTracks.slice(0, 40),
      source: "recommendations",
    });
  }

  if (baseLoaded && recentTracks.length > 0) {
    sections.push({
      id: "spotlighted-uploads",
      title: "Spotlighted Uploads",
      type: "tracks",
      items: recentTracks.slice(0, 32),
      source: "recommendations",
    });
  }

  sections.push({
    id: "genres",
    title: "Genres",
    type: "genres",
    items: BROWSE_GENRES,
    source: "monochrome",
  });

  return sections;
}

function mapAlbumToHomeAlbum(album: TidalAlbum): HomeAlbum {
  return {
    id: album.sourceId || album.id,
    title: album.title,
    artist: album.artist?.name || album.artists?.[0]?.name || "Various Artists",
    artistId: album.artist?.id || album.artists?.[0]?.id,
    coverUrl: getTidalImageUrl(album.cover, "750x750"),
    releaseDate: album.releaseDate,
    source: "qobuz",
  };
}

function mapArtistToHomeArtist(artist: TidalArtist): HomeArtist {
  return {
    id: artist.id,
    name: artist.name,
    imageUrl: artist.picture ? getTidalImageUrl(artist.picture, "750x750") : "/placeholder.svg",
    source: "qobuz",
  };
}

function mapPlaylistToHomePlaylist(playlist: TidalPlaylist): HomePlaylist {
  return {
    id: playlist.uuid,
    title: playlist.title,
    description: playlist.description || "",
    trackCount: playlist.numberOfTracks || 0,
    coverUrl: playlist.squareImage || playlist.image || "/placeholder.svg",
    source: "qobuz",
  };
}

async function buildGenreDiscoverySections() {
  const settled = await Promise.allSettled(
    DISCOVERY_SECTION_DEFINITIONS.map(async (definition) => {
      if (definition.type === "albums") {
        const albums = await searchQobuzAlbums(definition.query, 18);
        return {
          id: definition.id,
          title: definition.title,
          type: "albums" as const,
          items: albums.map(mapAlbumToHomeAlbum).filter((album) => album.coverUrl !== "/placeholder.svg").slice(0, 18),
          source: "recommendations" as const,
        };
      }

      if (definition.type === "artists") {
        const artists = await searchQobuzArtists(definition.query, 18);
        return {
          id: definition.id,
          title: definition.title,
          type: "artists" as const,
          items: artists.map(mapArtistToHomeArtist).slice(0, 18),
          source: "recommendations" as const,
        };
      }

      if (definition.type === "playlists") {
        const playlists = await searchQobuzPlaylists(definition.query, 18);
        return {
          id: definition.id,
          title: definition.title,
          type: "playlists" as const,
          items: playlists.map(mapPlaylistToHomePlaylist).slice(0, 18),
          source: "recommendations" as const,
        };
      }

      const tracks = await searchQobuzTracks(definition.query, 24);
      return {
        id: definition.id,
        title: definition.title,
        type: "tracks" as const,
        items: dedupeTracks(tracks.map((track) => qobuzTrackToAppTrack(track))).slice(0, 24),
        source: "recommendations" as const,
      };
    }),
  );

  return settled
    .flatMap((entry) => entry.status === "fulfilled" ? [entry.value] : [])
    .filter((section) => section.items.length > 0);
}

async function buildEnhancedSections(newReleases: HomeAlbum[]) {
  const newTracks = newReleases.length > 0
    ? await loadNewReleaseTracks(newReleases).catch(() => [] as Track[])
    : [];
  const genreDiscoverySections = await buildGenreDiscoverySections().catch(() => [] as BrowseHotNewSection[]);

  const sections: BrowseHotNewSection[] = [];

  if (newTracks.length > 0) {
    sections.push({
      id: "new-tracks",
      title: "New Tracks",
      type: "tracks",
      items: newTracks,
      source: "recommendations",
    });
  }

  return [...sections, ...genreDiscoverySections];
}

function mergeSections(...collections: BrowseHotNewSection[][]) {
  const deduped = new Map<string, BrowseHotNewSection>();

  for (const sections of collections) {
    for (const section of sections) {
      const key = section.title.toLowerCase();
      if (!deduped.has(key)) {
        deduped.set(key, section);
      }
    }
  }

  return Array.from(deduped.values());
}

export function useBrowseHotNew({
  baseLoaded,
  newReleases,
  recommendedAlbums,
  recommendedArtists,
  recommendedTracks,
  recentTracks,
}: UseBrowseHotNewOptions) {
  const [editorsPicks, setEditorsPicks] = useState<HomeAlbum[]>([]);
  const [editorsLoaded, setEditorsLoaded] = useState(false);
  const [enhancedSections, setEnhancedSections] = useState<BrowseHotNewSection[]>([]);
  const [enhancedLoaded, setEnhancedLoaded] = useState(false);
  const [error, setError] = useState(false);

  const quickSections = useMemo(
    () =>
      createQuickSections({
        baseLoaded,
        editorsPicks,
        newReleases,
        recommendedAlbums,
        recommendedArtists,
        recommendedTracks,
        recentTracks,
      }),
    [
      baseLoaded,
      editorsPicks,
      newReleases,
      recommendedAlbums,
      recommendedArtists,
      recommendedTracks,
      recentTracks,
    ],
  );

  const fallbackSections = useMemo(
    () => mergeSections(quickSections, enhancedSections),
    [enhancedSections, quickSections],
  );
  const sections = fallbackSections;

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const picks = await fetchEditorsPicks();
        if (!cancelled) {
          setEditorsPicks(picks);
        }
      } catch {
        if (!cancelled) {
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setEditorsLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!baseLoaded) {
      setEnhancedSections([]);
      setEnhancedLoaded(false);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const nextSections = await buildEnhancedSections(newReleases);
        if (!cancelled) {
          setEnhancedSections(nextSections);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setEnhancedSections([]);
        }
      } finally {
        if (!cancelled) {
          setEnhancedLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [baseLoaded, newReleases]);

  return {
    error,
    enhancedLoaded,
    loaded: sections.length > 0 || editorsLoaded || (baseLoaded && enhancedLoaded),
    sections,
  };
}
