import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, ExternalLink, FileSpreadsheet, Pause, Play, Plus, Search, Share, Shuffle, X } from "@/lib/icons/lucide-wrapper";
import { toast } from "sonner";

import { PageTransition } from "@/components/layout/PageTransition";
import { DetailActionBar, DETAIL_ACTION_BUTTON_CLASS, DETAIL_PRIMARY_ACTION_BUTTON_CLASS } from "@/components/detail/DetailActionBar";
import { DetailHero } from "@/components/detail/DetailHero";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { TrackListRow } from "@/components/detail/TrackListRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { usePlayer } from "@/contexts/PlayerContext";
import { extractDominantColor } from "@/lib/ui/colorExtractor";
import { copyPlainTextToClipboard } from "@/lib/ui/mediaNavigation";
import { resolveArtistGridTrackCanvasColor } from "@/lib/artist-grid/artistGridTrackColors";
import { getArtworkColorSampleUrl } from "@/lib/track/trackArtwork";
import { cn } from "@/lib/utils/utils";
import { isSameTrack, normalizeTrackIdentity } from "@/lib/track/trackIdentity";
import {
  buildArtistGridPlaybackProxyUrl,
  normalizeArtistGridSourceUrl,
  resolveArtistGridPlayableUrl,
} from "@/lib/artist-grid/artistGridPlayback";
import {
  buildArtistGridTrackerUrl,
  fetchArtistGridTracker,
  getArtistGridSheetEditUrl,
  getArtistGridTrackCount,
  normalizeArtistGridArtistName,
  type ArtistGridTrackerEra,
  type ArtistGridTrackerLeak,
  type ArtistGridTrackerResponse,
} from "@/lib/api/unreleasedArchiveApi";
import { PANEL_SURFACE_CLASS } from "@/components/ui/surfaceStyles";
import type { Track } from "@/types/music";

const artistGridArtworkColorCache = new Map<string, string>();

function generateArtistGridTrackId(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(index);
    hash |= 0;
  }

  return `artistgrid-${Math.abs(hash).toString(36)}`;
}

function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  return /^https?:\/\//i.test(value.trim());
}

function getArtistGridLeakCandidateUrls(leak: ArtistGridTrackerLeak) {
  const values = [
    ...(Array.isArray(leak.urls) ? leak.urls : []),
    leak.url,
    leak.quality,
    leak.available_length,
  ];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (!isHttpUrl(value)) continue;
    const normalized = normalizeArtistGridSourceUrl(value);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function getPrimaryLeakUrl(leak: ArtistGridTrackerLeak) {
  return getArtistGridLeakCandidateUrls(leak)[0] || null;
}

function getArtistGridPlayableSource(url: string) {
  const normalized = normalizeArtistGridSourceUrl(url);

  if (/\.(mp3|m4a|aac|wav|flac|ogg|opus)(?:$|[?#])/i.test(normalized)) return "direct";
  if (/https?:\/\/pillows\.su\/f\//i.test(normalized)) return "pillows";
  if (/https?:\/\/music\.froste\.lol\/song\//i.test(normalized)) return "froste";
  if (/https?:\/\/krakenfiles\.com\/view\//i.test(normalized)) return "krakenfiles";
  if (/https?:\/\/pixeldrain\.com\/d\//i.test(normalized)) return "pixeldrain";
  if (/https?:\/\/juicewrldapi\.com\/juicewrld/i.test(normalized)) return "juicewrldapi";
  if (/https?:\/\/.*imgur\.gg/i.test(normalized)) return "imgur";
  if (/https?:\/\/files\.yetracker\.org\/f\//i.test(normalized)) return "yetracker";
  if (/https?:\/\/(www\.)?soundcloud\.com\//i.test(normalized)) return "soundcloud";
  if (/https?:\/\/tidal\.com\//i.test(normalized)) return "tidal";
  if (/https?:\/\/(open\.)?qobuz\.com\/track\//i.test(normalized)) return "qobuz";
  return "unknown";
}

function canResolveArtistGridPlayableUrl(leak: ArtistGridTrackerLeak) {
  return getArtistGridLeakCandidateUrls(leak).some((url) => getArtistGridPlayableSource(url) !== "unknown");
}

function parseArtistGridTrackDuration(value?: string) {
  if (!value) return 0;
  const normalized = value.trim();
  const parts = normalized.split(":").map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isFinite(part))) return 0;
  if (parts.length === 2) return (parts[0] * 60) + parts[1];
  if (parts.length === 3) return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
  return 0;
}

function getArtistGridTrackYear(...values: Array<string | undefined>) {
  for (const value of values) {
    const match = value?.match(/\b(19|20)\d{2}\b/);
    if (match) return Number.parseInt(match[0], 10);
  }
  return 0;
}

function filterEraData(era: ArtistGridTrackerEra, normalizedQuery: string) {
  if (!normalizedQuery) return era;

  const groups = Object.entries(era.data || {}).reduce<Record<string, ArtistGridTrackerLeak[]>>((acc, [groupName, tracks]) => {
    const filteredTracks = tracks.filter((track) => {
      const haystack = [
        track.name,
        track.extra,
        track.description,
        track.type,
        track.available_length,
        track.quality,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery) || groupName.toLowerCase().includes(normalizedQuery);
    });

    if (filteredTracks.length > 0) {
      acc[groupName] = filteredTracks;
    }

    return acc;
  }, {});

  return {
    ...era,
    data: groups,
  };
}

export default function ArtistGridTrackerPage() {
  const { sheetId = "" } = useParams<{ sheetId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToQueue, currentTrack, isPlaying, play, togglePlay } = usePlayer();
  const { isLiked, toggleLike } = useLikedSongs();
  const [data, setData] = useState<ArtistGridTrackerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedEraDescriptions, setExpandedEraDescriptions] = useState<Record<string, boolean>>({});
  const [resolvedPlayableUrls, setResolvedPlayableUrls] = useState<Map<string, string>>(new Map());
  const requestedTab = searchParams.get("tab")?.trim() || undefined;
  const deferredQuery = useDeferredValue(searchQuery);
  useEffect(() => {
    if (!/^[a-zA-Z0-9_-]{44}$/.test(sheetId)) {
      setError("This ArtistGrid tracker id is not valid.");
      return;
    }

    let cancelled = false;
    setError(null);

    void (async () => {
      try {
        const next = await fetchArtistGridTracker(sheetId, requestedTab);
        if (cancelled) return;
        if (!next?.eras || Object.keys(next.eras).length === 0) {
          setError("This tracker returned no eras for the selected tab.");
          setData(null);
          return;
        }

        setData(next);
      } catch (nextError) {
        if (!cancelled) {
          setError(nextError instanceof Error ? nextError.message : "Could not load ArtistGrid tracker.");
          setData(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [requestedTab, sheetId]);

  const artistQueryName = searchParams.get("artist")?.trim() || "";
  const pageTitle = useMemo(
    () => artistQueryName || normalizeArtistGridArtistName(String(data?.name || "ArtistGrid Tracker")),
    [artistQueryName, data?.name],
  );

  const filteredEras = useMemo(() => {
    if (!data) return [];
    const normalizedQuery = deferredQuery.trim().toLowerCase();

    return Object.entries(data.eras)
      .map(([eraKey, era]) => [eraKey, filterEraData(era, normalizedQuery)] as const)
      .filter(([, era]) => Object.values(era.data || {}).some((items) => items.length > 0));
  }, [data, deferredQuery]);

  const trackCount = useMemo(() => (data ? getArtistGridTrackCount(data.eras) : 0), [data]);
  const currentTab = data?.current_tab || requestedTab || "";
  const rawArtworkUrl = Object.values(data?.eras || {}).find((era) => era.image)?.image || "/placeholder.svg";
  const artworkUrl = rawArtworkUrl !== "/placeholder.svg" && rawArtworkUrl.startsWith("http")
    ? `/api/image-proxy?url=${encodeURIComponent(rawArtworkUrl)}`
    : rawArtworkUrl;
  const [resolvedArtworkColors, setResolvedArtworkColors] = useState<Record<string, string>>({});
  const visiblePlayableLeaks = useMemo(
    () =>
      filteredEras.flatMap(([, era]) =>
        Object.values(era.data || {})
          .flatMap((leaks) => leaks)
          .filter((leak) => canResolveArtistGridPlayableUrl(leak))
          .map((leak) => ({ era, leak })),
      ),
    [filteredEras],
  );

  useEffect(() => {
    const distinctArtworkUrls = Array.from(new Set(
      [artworkUrl, ...filteredEras.map(([, era]) => era.image).filter((value): value is string => Boolean(value))],
    )).filter((value) => value !== "/placeholder.svg");

    if (distinctArtworkUrls.length === 0) return;

    let cancelled = false;

    const cachedEntries = distinctArtworkUrls
      .map((url) => [url, artistGridArtworkColorCache.get(url)] as const)
      .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));

    if (cachedEntries.length > 0) {
      setResolvedArtworkColors((current) => {
        const next = { ...current };
        let changed = false;
        for (const [url, color] of cachedEntries) {
          if (next[url] === color) continue;
          next[url] = color;
          changed = true;
        }
        return changed ? next : current;
      });
    }

    distinctArtworkUrls.forEach((url) => {
      if (artistGridArtworkColorCache.has(url)) return;

      void extractDominantColor(getArtworkColorSampleUrl(url)).then((color) => {
        if (cancelled || !color) return;
        artistGridArtworkColorCache.set(url, color);
        setResolvedArtworkColors((current) => (
          current[url] === color
            ? current
            : { ...current, [url]: color }
        ));
      });
    });

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, filteredEras]);

  const createArtistGridTrack = useCallback(({
    leak,
    era,
    fallbackKey,
    isUnavailable = false,
    playableUrl,
    sourceUrl,
  }: {
    leak: ArtistGridTrackerLeak;
    era: ArtistGridTrackerEra;
    fallbackKey: string;
    isUnavailable?: boolean;
    playableUrl?: string;
    sourceUrl?: string | null;
  }): Track => {
    const rawCoverUrl = era.image || artworkUrl;
    const coverUrl = rawCoverUrl !== "/placeholder.svg" && rawCoverUrl.startsWith("http") && !rawCoverUrl.includes("image-proxy")
      ? `/api/image-proxy?url=${encodeURIComponent(rawCoverUrl)}`
      : rawCoverUrl;
    const proxiedPlayableUrl = playableUrl ? buildArtistGridPlaybackProxyUrl(playableUrl) : null;

    return normalizeTrackIdentity({
      id: generateArtistGridTrackId(fallbackKey),
      title: leak.name || "Unknown Track",
      artist: pageTitle,
      album: era.name || pageTitle,
      duration: parseArtistGridTrackDuration(leak.track_length),
      year: getArtistGridTrackYear(leak.file_date, leak.leak_date, era.timeline),
      coverUrl,
      canvasColor: resolveArtistGridTrackCanvasColor({
        artworkColor: resolvedArtworkColors[coverUrl],
        eraBackgroundColor: era.backgroundColor,
      }),
      sourceId: sourceUrl ? `${sheetId}:${sourceUrl}` : undefined,
      streamUrl: proxiedPlayableUrl || undefined,
      streamUrls: proxiedPlayableUrl ? {
        HIGH: proxiedPlayableUrl,
      } : undefined,
      streamTypes: proxiedPlayableUrl ? {
        HIGH: "direct",
      } : undefined,
      audioQuality: "HIGH",
      isUnavailable,
    });
  }, [artworkUrl, pageTitle, resolvedArtworkColors, sheetId]);

  const createPlayableTrack = useCallback((leak: ArtistGridTrackerLeak, era: ArtistGridTrackerEra, sourceUrl: string, playableUrl: string): Track => {
    return createArtistGridTrack({
      leak,
      era,
      fallbackKey: `${sheetId}:${era.name}:${leak.name}:${sourceUrl}`,
      playableUrl,
      sourceUrl,
    });
  }, [createArtistGridTrack, sheetId]);

  const playableQueue = useMemo(
    () =>
      filteredEras.flatMap(([, era]) =>
        Object.values(era.data || {}).flatMap((leaks) =>
          leaks.flatMap((leak) => {
            const sourceUrl = getPrimaryLeakUrl(leak);
            if (!sourceUrl) return [];

            const playableUrl = resolvedPlayableUrls.get(sourceUrl);
            if (!playableUrl) return [];

            return [createPlayableTrack(leak, era, sourceUrl, playableUrl)];
          }),
        ),
      ),
    [createPlayableTrack, filteredEras, resolvedPlayableUrls],
  );

  const buildPlayableQueue = useCallback((selectedUrl: string, selectedPlayableUrl: string) => {
    const queue: Track[] = [];

    for (const [, era] of filteredEras) {
      for (const leaks of Object.values(era.data || {})) {
        for (const leak of leaks) {
          const sourceUrl = getPrimaryLeakUrl(leak);
          if (!sourceUrl) continue;

          const playableUrl = sourceUrl === selectedUrl
            ? selectedPlayableUrl
            : resolvedPlayableUrls.get(sourceUrl);

          if (!playableUrl) continue;
          queue.push(createPlayableTrack(leak, era, sourceUrl, playableUrl));
        }
      }
    }

    return queue;
  }, [createPlayableTrack, filteredEras, resolvedPlayableUrls]);

  const resolveLeakPlayback = useCallback(async (leak: ArtistGridTrackerLeak) => {
    const candidates = getArtistGridLeakCandidateUrls(leak);

    for (const candidate of candidates) {
      const cached = resolvedPlayableUrls.get(candidate);
      if (cached) {
        return { playableUrl: cached, sourceUrl: candidate };
      }

      const playableUrl = await resolveArtistGridPlayableUrl(candidate);
      if (!playableUrl) continue;

      setResolvedPlayableUrls((current) => {
        const next = new Map(current);
        next.set(candidate, playableUrl);
        return next;
      });

      return { playableUrl, sourceUrl: candidate };
    }

    return null;
  }, [resolvedPlayableUrls]);

  const handlePlayLeak = useCallback(async (leak: ArtistGridTrackerLeak, era: ArtistGridTrackerEra) => {
    const resolved = await resolveLeakPlayback(leak);
    if (!resolved) {
      toast.error("This ArtistGrid link could not be turned into an in-app stream.");
      return;
    }

    const track = createPlayableTrack(leak, era, resolved.sourceUrl, resolved.playableUrl);
    if (currentTrack && isSameTrack(currentTrack, track)) {
      togglePlay();
      return;
    }

    const queue = buildPlayableQueue(resolved.sourceUrl, resolved.playableUrl);
    play(track, queue.length > 0 ? queue : [track]);
  }, [buildPlayableQueue, createPlayableTrack, currentTrack, play, resolveLeakPlayback, togglePlay]);

  const handleQueueLeak = useCallback(async (leak: ArtistGridTrackerLeak, era: ArtistGridTrackerEra) => {
    const resolved = await resolveLeakPlayback(leak);
    if (!resolved) {
      toast.error("This ArtistGrid link is not available for in-app queueing yet.");
      return;
    }

    addToQueue(createPlayableTrack(leak, era, resolved.sourceUrl, resolved.playableUrl));
    toast.success(`Queued ${leak.name || "track"}`);
  }, [addToQueue, createPlayableTrack, resolveLeakPlayback]);

  const handlePlayVisibleLeak = useCallback(async (mode: "first" | "shuffle" = "first") => {
    if (visiblePlayableLeaks.length === 0) {
      toast.error("No playable entries are currently available in this view.");
      return;
    }

    const selected =
      mode === "shuffle"
        ? visiblePlayableLeaks[Math.floor(Math.random() * visiblePlayableLeaks.length)]
        : visiblePlayableLeaks[0];

    await handlePlayLeak(selected.leak, selected.era);
  }, [handlePlayLeak, visiblePlayableLeaks]);

  const handleShareTracker = useCallback(async () => {
    await copyPlainTextToClipboard(window.location.href);
    toast.success("Tracker link copied to clipboard");
  }, []);

  const handleSelectTab = (tab: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (!data || tab === data.tabs[0]) {
      nextParams.delete("tab");
    } else {
      nextParams.set("tab", tab);
    }

    setSearchParams(nextParams);
  };

  const sheetUrl = getArtistGridSheetEditUrl(`https://docs.google.com/spreadsheets/d/${sheetId}/edit`);
  const sourceTrackerUrl = buildArtistGridTrackerUrl(sheetId, artistQueryName || pageTitle, currentTab || undefined);
  const isCurrentTracker = Boolean(currentTrack?.sourceId?.startsWith(`${sheetId}:`));
  const sourceTrackerName = data?.name ? normalizeArtistGridArtistName(String(data.name)) : "";
  const heroBody = (
    <div className="max-w-3xl">
      <p
        className="overflow-hidden text-sm leading-7 text-white/84 md:text-[15px] md:leading-8"
        style={{
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: 3,
        }}
      >
        A cleaner in-app view of the current ArtistGrid tab with search, quick play, and source links.
      </p>
      {artistQueryName && sourceTrackerName && sourceTrackerName !== artistQueryName ? (
        <p className="mt-4 text-sm font-medium text-white/62">
          Source tracker name: {sourceTrackerName}
        </p>
      ) : null}
    </div>
  );
  const heroMeta = (
    <>
      {currentTab ? (
        <span className="detail-chip">
          <span>Tab</span>
          <strong>{currentTab}</strong>
        </span>
      ) : null}
      <span className="detail-chip">
        <span>Entries</span>
        <strong>{trackCount}</strong>
      </span>
      <span className="detail-chip">
        <span>Playable</span>
        <strong>{visiblePlayableLeaks.length}</strong>
      </span>
      <span className="detail-chip">
        <span>Eras</span>
        <strong>{filteredEras.length}</strong>
      </span>
    </>
  );

  return (
    <PageTransition>
      <div className="artist-page-shell page-shell home-page-surface bg-black hover-desaturate-page">
          <DetailHero
            artworkUrl={artworkUrl}
            accentColor={resolvedArtworkColors[artworkUrl]}
            dragPayload={playableQueue.length > 0 ? {
              label: pageTitle,
              source: "selection",
              tracks: playableQueue,
            } : undefined}
            label="ArtistGrid"
            title={pageTitle}
            body={heroBody}
            meta={heroMeta}
          />

          {error ? (
            <section className={cn("artist-page-section home-motion-section page-panel px-5 py-12 md:px-6", PANEL_SURFACE_CLASS)}>
              <div className="flex flex-col items-center gap-4 text-center">
                <AlertTriangle className="h-8 w-8 text-white/48" />
                <div className="space-y-2">
                  <h2 className="text-2xl font-black tracking-tight text-white">Tracker unavailable</h2>
                  <p className="max-w-xl text-sm leading-6 text-white/60">{error}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button
                    variant="secondary"
                    onClick={() => window.open(sheetUrl, "_blank", "noopener,noreferrer")}
                  >
                    <FileSpreadsheet className="hero-action-icon w-4 h-4 mr-2" />
                    <span className="hero-action-label relative z-10">Open Sheet</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => window.open(sourceTrackerUrl, "_blank", "noopener,noreferrer")}
                  >
                    <ExternalLink className="hero-action-icon w-4 h-4 mr-2" />
                    <span className="hero-action-label relative z-10">Open Source Tracker</span>
                  </Button>
                </div>
              </div>
            </section>
          ) : data ? (
            <>
                <DetailActionBar columns={5}>
                  <Button
                    variant="secondary"
                    className={DETAIL_PRIMARY_ACTION_BUTTON_CLASS}
                    onClick={() => {
                      if (isCurrentTracker) {
                        togglePlay();
                        return;
                      }

                      void handlePlayVisibleLeak("first");
                    }}
                    disabled={visiblePlayableLeaks.length === 0}
                  >
                    {isCurrentTracker && isPlaying ? (
                      <Pause className="hero-action-icon w-4 h-4 mr-2 fill-current" />
                    ) : (
                      <Play className="hero-action-icon w-4 h-4 mr-2 fill-current" />
                    )}
                    <span className="hero-action-label relative z-10">Play</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className={DETAIL_ACTION_BUTTON_CLASS}
                    onClick={() => void handlePlayVisibleLeak("shuffle")}
                    disabled={visiblePlayableLeaks.length === 0}
                  >
                    <Shuffle className="hero-action-icon w-4 h-4 mr-2" />
                    <span className="hero-action-label relative z-10">Shuffle</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className={DETAIL_ACTION_BUTTON_CLASS}
                    onClick={() => window.open(sheetUrl, "_blank", "noopener,noreferrer")}
                  >
                    <FileSpreadsheet className="hero-action-icon w-4 h-4 mr-2" />
                    <span className="hero-action-label relative z-10">Open Sheet</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className={DETAIL_ACTION_BUTTON_CLASS}
                    onClick={() => window.open(sourceTrackerUrl, "_blank", "noopener,noreferrer")}
                  >
                    <ExternalLink className="hero-action-icon w-4 h-4 mr-2" />
                    <span className="hero-action-label relative z-10">Open Original</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className={DETAIL_ACTION_BUTTON_CLASS}
                    onClick={() => void handleShareTracker()}
                >
                  <Share className="hero-action-icon w-4 h-4 mr-2" />
                  <span className="hero-action-label relative z-10">Share</span>
                </Button>
              </DetailActionBar>

              <div className="flex flex-col gap-4 px-4 py-3 md:flex-row md:items-center md:justify-between md:px-6">
                <div className="hide-scrollbar flex items-center gap-1.5 overflow-x-auto py-1">
                  {data.tabs.map((tab) => {
                    const active = tab === currentTab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => handleSelectTab(tab)}
                        className={cn(
                          "h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold uppercase tracking-wider transition-all duration-200 border",
                          active
                            ? "border-[hsl(var(--player-waveform))] bg-[hsl(var(--player-waveform))] text-black font-bold"
                            : "border-white/5 bg-white/[0.02] text-white/60 hover:bg-white/[0.08] hover:text-white",
                        )}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full md:max-w-xs">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/34" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search entries..."
                    className="h-9 rounded-full border-white/5 bg-white/[0.02] pl-10 pr-9 text-xs text-white placeholder:text-white/28 focus-visible:ring-1 focus-visible:ring-white/10"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 z-10 h-6 w-6 -translate-y-1/2 inline-flex items-center justify-center rounded-full text-white/40 hover:text-white transition-colors"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              <>
                  {filteredEras.length > 0 ? (
                    <div className="space-y-6">
                      {filteredEras.map(([eraKey, era]) => (
                        <section key={eraKey} className={cn("artist-page-section home-motion-section page-panel overflow-hidden border border-white/[0.04] divide-y divide-white/[0.03]", PANEL_SURFACE_CLASS)}>
                          <div className="artist-page-header home-section-header hover-desaturate-meta px-4 pt-5 pb-3 md:px-6 bg-white/[0.01]">
                            <div className="max-w-3xl">
                              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-white/30">
                                <span
                                  className="h-2 w-2 rounded-full border border-white/10"
                                  style={era.backgroundColor ? { backgroundColor: era.backgroundColor } : undefined}
                                />
                                <span>{currentTab || "Tracker"}</span>
                                {era.timeline ? <span className="text-white/20">/</span> : null}
                                {era.timeline ? <span>{era.timeline}</span> : null}
                              </div>
                              <h2 className="text-lg font-bold tracking-tight text-white md:text-xl">{era.name}</h2>
                              {era.description ? (
                                <p className="mt-1 text-xs leading-relaxed text-white/50 max-w-2xl line-clamp-2" title={era.description}>
                                  {era.description}
                                </p>
                              ) : null}
                            </div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">
                              {Object.values(era.data || {}).reduce((sum, leaks) => sum + leaks.length, 0)} entries
                            </p>
                          </div>

                          <div className="divide-y divide-white/[0.03]">
                            {Object.entries(era.data || {}).map(([groupName, leaks]) => (
                              <div key={`${eraKey}-${groupName}`} className="divide-y divide-white/[0.02]">
                                <div className="flex items-center justify-between gap-3 px-4 py-2 pt-4 pb-2 md:px-6 text-[10px] font-bold uppercase tracking-widest text-white/24 bg-white/[0.005]">
                                  <span>{groupName}</span>
                                  <span>{leaks.length} entries</span>
                                </div>

                                <div className="divide-y divide-white/[0.02]">
                                  {leaks.map((leak, index) => {
                                    const primaryUrl = getPrimaryLeakUrl(leak);
                                    const resolvedPrimaryPlayableUrl = primaryUrl ? resolvedPlayableUrls.get(primaryUrl) : undefined;
                                    const leakPlayable = canResolveArtistGridPlayableUrl(leak);
                                    const isCurrentLeak = Boolean(
                                      currentTrack
                                        && primaryUrl
                                        && resolvedPrimaryPlayableUrl
                                        && isSameTrack(currentTrack, createPlayableTrack(leak, era, primaryUrl, resolvedPrimaryPlayableUrl)),
                                    );
                                    const leakTrack: Track = resolvedPrimaryPlayableUrl && primaryUrl
                                      ? createPlayableTrack(leak, era, primaryUrl, resolvedPrimaryPlayableUrl)
                                      : createArtistGridTrack({
                                          leak,
                                          era,
                                          fallbackKey: `${sheetId}:${eraKey}:${groupName}:${leak.name}:${index}`,
                                          isUnavailable: !leakPlayable,
                                          sourceUrl: primaryUrl,
                                        });
                                    const contextMenuTrack = resolvedPrimaryPlayableUrl && primaryUrl
                                      ? leakTrack
                                      : { ...leakTrack, isUnavailable: true };
                                    const titleBadges = [leak.type, leak.quality].filter(Boolean).slice(0, 2);
                                    const rowSubtitle = leak.extra && leak.extra !== groupName ? leak.extra : null;
                                    const rowSubtitleText = [rowSubtitle, leak.description].filter(Boolean).join(" • ");

                                    return (
                                      <div
                                        key={`${eraKey}-${groupName}-${leak.name}-${index}`}
                                      >
                                        <TrackContextMenu track={contextMenuTrack} tracks={playableQueue} touchMenuMode="swipe-left">
                                          <TrackListRow
                                            actionSlotLayout="double"
                                            className={cn("!min-h-[64px] py-2", !isCurrentLeak && "bg-transparent")}
                                            desktopMeta={(
                                              <div
                                                className={cn(
                                                  "truncate text-[11px] font-semibold uppercase tracking-wider",
                                                  isCurrentLeak
                                                    ? "text-black"
                                                    : "text-white/28 transition-colors duration-200 group-hover:text-[hsl(var(--dynamic-accent-foreground))]",
                                                )}
                                              >
                                                {leak.leak_date || leak.file_date || ""}
                                              </div>
                                            )}
                                            disabled={!leakPlayable}
                                            disabledLabel="Unavailable"
                                            index={index}
                                            isCurrent={isCurrentLeak}
                                            isLiked={leakPlayable && isLiked(leakTrack.id)}
                                            isPlaying={isCurrentLeak && isPlaying}
                                            middleContent={null}
                                            onPlay={() => {
                                              if (leakPlayable) {
                                                void handlePlayLeak(leak, era);
                                                return;
                                              }

                                              if (primaryUrl) {
                                                window.open(primaryUrl, "_blank", "noopener,noreferrer");
                                              }
                                            }}
                                            subtitle={(
                                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                                {rowSubtitleText ? (
                                                  <span
                                                    className={cn(
                                                      "min-w-0 text-xs",
                                                      isCurrentLeak ? "text-black/82" : "text-white/45",
                                                    )}
                                                    title={rowSubtitleText}
                                                  >
                                                    {rowSubtitleText}
                                                  </span>
                                                ) : null}
                                                {titleBadges.map((item) => (
                                                  <span
                                                    key={`${leak.name}-${item}-subtitle`}
                                                    className={cn(
                                                      "rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
                                                      isCurrentLeak
                                                        ? "border-black/15 bg-black/10 text-black/72"
                                                        : "border-white/5 bg-white/[0.01] text-white/34",
                                                    )}
                                                  >
                                                    {item}
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                            title={leak.name || "Unknown Track"}
                                            onToggleLike={leakPlayable ? () => toggleLike(leakTrack) : undefined}
                                            track={leakTrack}
                                            actionSlot={(
                                              <>
                                                {leakPlayable ? (
                                                  <button
                                                    type="button"
                                                    aria-label={`Queue ${leak.name || "track"}`}
                                                    className={cn(
                                                      "inline-flex h-8 w-8 items-center justify-center rounded-[var(--control-radius)] transition-colors",
                                                      isCurrentLeak
                                                        ? "text-black/78 hover:bg-black/10 hover:text-black"
                                                        : "text-white/66 hover:bg-white/10 hover:text-white",
                                                    )}
                                                    onClick={(event) => {
                                                      event.preventDefault();
                                                      event.stopPropagation();
                                                      void handleQueueLeak(leak, era);
                                                    }}
                                                  >
                                                    <Plus className="h-4 w-4" />
                                                  </button>
                                                ) : null}
                                                {primaryUrl ? (
                                                  <button
                                                    type="button"
                                                    aria-label={`Open source for ${leak.name || "track"}`}
                                                    className={cn(
                                                      "inline-flex h-8 w-8 items-center justify-center rounded-[var(--control-radius)] transition-colors",
                                                      isCurrentLeak
                                                        ? "text-black/78 hover:bg-black/10 hover:text-black"
                                                        : "text-white/66 hover:bg-white/10 hover:text-white",
                                                    )}
                                                    onClick={(event) => {
                                                      event.preventDefault();
                                                      event.stopPropagation();
                                                      window.open(primaryUrl, "_blank", "noopener,noreferrer");
                                                    }}
                                                  >
                                                    <ArrowUpRight className="h-4 w-4" />
                                                  </button>
                                                ) : null}
                                              </>
                                            )}
                                          />
                                        </TrackContextMenu>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <section className={cn("artist-page-section home-motion-section page-panel px-5 py-12 md:px-6", PANEL_SURFACE_CLASS)}>
                      <div className="flex flex-col items-center gap-4 text-center">
                        <Search className="h-6 w-6 text-white/36" />
                        <div className="space-y-2">
                          <h2 className="text-2xl font-black tracking-tight text-white">No entries matched</h2>
                          <p className="max-w-xl text-sm leading-6 text-white/60">Try a looser query or switch to another tracker tab.</p>
                        </div>
                      </div>
                    </section>
                  )}
              </>
            </>
          ) : null}
      </div>
    </PageTransition>
  );
}
