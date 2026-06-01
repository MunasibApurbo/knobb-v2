import { useEffect, useMemo, useRef, useState } from "react";

import type { SearchAlbumResult, SearchArtistResult, SearchPlaylistResult } from "@/contexts/SearchContext";
import type { Track } from "@/types/music";

type QobuzLibraryDiscoveryResults = {
  albums: SearchAlbumResult[];
  artists: SearchArtistResult[];
  playlists: SearchPlaylistResult[];
  tracks: Track[];
};

type QobuzLibraryDiscoveryStatus = "idle" | "loading" | "ready" | "error";

const EMPTY_RESULTS: QobuzLibraryDiscoveryResults = {
  albums: [],
  artists: [],
  playlists: [],
  tracks: [],
};

const DISCOVERY_CACHE_TTL_MS = 5 * 60 * 1000;

function uniqueBy<T>(items: T[], getKey: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = getKey(item).trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function useQobuzLibraryDiscovery(searchQuery: string, suggestionSeed: string) {
  const activeQuery = useMemo(() => {
    return searchQuery.trim();
  }, [searchQuery]);
  const isSuggestionMode = false;
  const [results, setResults] = useState<QobuzLibraryDiscoveryResults>(EMPTY_RESULTS);
  const [status, setStatus] = useState<QobuzLibraryDiscoveryStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef(new Map<string, { expiresAt: number; results: QobuzLibraryDiscoveryResults }>());
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!activeQuery) {
      requestIdRef.current += 1;
      setResults(EMPTY_RESULTS);
      setStatus("idle");
      setError(null);
      return;
    }

    const cacheKey = activeQuery.toLowerCase();
    const cached = cacheRef.current.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      setResults(cached.results);
      setStatus("ready");
      setError(null);
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setStatus("loading");
    setError(null);

    const timeoutId = window.setTimeout(() => {
      void import("@/lib/api/qobuzReferenceSearch")
        .then((module) => module.searchQobuzReference(activeQuery))
        .then((nextResults) => {
          if (requestIdRef.current !== requestId) return;

          const trimmedResults = {
            albums: uniqueBy(nextResults.albums, (album) => `${album.title}:${album.artist}`).slice(0, isSuggestionMode ? 4 : 5),
            artists: uniqueBy(nextResults.artists, (artist) => artist.name).slice(0, isSuggestionMode ? 5 : 6),
            playlists: uniqueBy(nextResults.playlists, (playlist) => playlist.title).slice(0, isSuggestionMode ? 3 : 4),
            tracks: uniqueBy(nextResults.tracks, (track) => `${track.title}:${track.artist}`).slice(0, 4),
          };

          cacheRef.current.set(cacheKey, {
            expiresAt: Date.now() + DISCOVERY_CACHE_TTL_MS,
            results: trimmedResults,
          });
          setResults(trimmedResults);
          setStatus("ready");
        })
        .catch((searchError) => {
          if (requestIdRef.current !== requestId) return;
          setResults(EMPTY_RESULTS);
          setStatus("error");
          setError(searchError instanceof Error ? searchError.message : "Qobuz is temporarily unavailable.");
        });
    }, searchQuery.trim() ? 220 : 420);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [activeQuery, isSuggestionMode, searchQuery]);

  return {
    activeQuery,
    error,
    isSuggestionMode,
    results,
    status,
  };
}
