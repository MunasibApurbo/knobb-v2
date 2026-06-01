import { useParams, useSearchParams } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { getTotalDuration } from "@/lib/utils/utils";
import { usePlayer } from "@/contexts/PlayerContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { Play, Pause, Shuffle, Share, AlertCircle, RefreshCw } from "@/lib/icons/lucide-wrapper";
import { Button } from "@/components/ui/button";
import { DetailActionBar, DETAIL_ACTION_BUTTON_CLASS } from "@/components/detail/DetailActionBar";
import { DetailHero } from "@/components/detail/DetailHero";
import { TrackListRow } from "@/components/detail/TrackListRow";
import { PageTransition } from "@/components/layout/PageTransition";
import { motion } from "framer-motion";
import { filterAudioTracks, getMix, tidalTrackToAppTrack } from "@/lib/api/musicApi";
import type { TidalMix } from "@/lib/api/musicApi";
import type { Track } from "@/types/music";
import { toast } from "sonner";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { VirtualizedTrackList } from "@/components/track/VirtualizedTrackList";
import { usePageMetadata } from "@/hooks/ui/usePageMetadata";
import { startPlaylistDrag } from "@/lib/playlist/playlistDrag";
import { copyPlainTextToClipboard } from "@/lib/ui/mediaNavigation";
import { isSameTrack } from "@/lib/track/trackIdentity";

type TrackMixCacheEntry = {
  mix: TidalMix;
  tracks: Track[];
};

const trackMixCache = new Map<string, TrackMixCacheEntry>();

const LOCAL_STORAGE_MIX_CACHE_KEY = "knobb:mix_cache:v2";
const MAX_LOCAL_STORAGE_MIXES = 20;

function loadTrackMixCache() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_MIX_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(([key, value]) => {
          trackMixCache.set(key, value);
        });
      }
    }
  } catch (e) {
    console.warn("Failed to load track mix cache from localStorage", e);
  }
}

function persistTrackMixCache() {
  if (typeof window === "undefined") return;
  try {
    const entries = Array.from(trackMixCache.entries()).slice(-MAX_LOCAL_STORAGE_MIXES);
    window.localStorage.setItem(LOCAL_STORAGE_MIX_CACHE_KEY, JSON.stringify(entries));
  } catch (e) {
    console.warn("Failed to persist track mix cache to localStorage", e);
  }
}

loadTrackMixCache();

export default function TrackMixPage() {
  const { mixId } = useParams();
  const [searchParams] = useSearchParams();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayer();
  const { isLiked, toggleLike } = useLikedSongs();
  
  const cacheKey = mixId || "";
  const cached = cacheKey ? trackMixCache.get(cacheKey) : null;

  const [mix, setMix] = useState<TidalMix | null>(() => cached?.mix ?? null);
  const [tracks, setTracks] = useState<Track[]>(() => cached?.tracks ?? []);
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState(false);
  const [sharePending, setSharePending] = useState(false);
  const fetchedRef = useRef<string>("");

  useEffect(() => {
    if (!mixId) return;
    const entry = trackMixCache.get(mixId);
    if (entry) {
      setMix(entry.mix);
      setTracks(entry.tracks);
      setLoading(false);
    } else {
      setMix(null);
      setTracks([]);
      setLoading(true);
    }
    setError(false);
  }, [mixId]);

  const fallbackTitle = searchParams.get("title") || "Track Mix";
  const fallbackArtist = searchParams.get("artist") || "";
  const fallbackCover = searchParams.get("cover") || "";
  const pageTitle = mix?.title?.trim() || fallbackTitle;
  const pageSubtitle = mix?.subTitle?.trim() || fallbackArtist;
  const pageDescription = mix?.description?.trim() || (fallbackTitle ? `Built around ${fallbackTitle}.` : "");
  const coverUrl = mix?.image || fallbackCover || tracks[0]?.coverUrl || "/placeholder.svg";

  usePageMetadata(!loading && !error && (mix || tracks.length > 0) ? {
    title: pageTitle,
    description: pageDescription || (pageSubtitle ? `Listen to ${pageTitle} by ${pageSubtitle} on Knobb.` : `Listen to ${pageTitle} on Knobb.`),
    image: coverUrl,
    imageAlt: `${pageTitle} mix artwork`,
    type: "music.playlist",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "MusicPlaylist",
      name: pageTitle,
      description:
        pageDescription ||
        (pageSubtitle ? `Listen to ${pageTitle} by ${pageSubtitle} on Knobb.` : `Listen to ${pageTitle} on Knobb.`),
      image: coverUrl,
      numTracks: tracks.length || undefined,
      url:
        typeof window !== "undefined"
          ? new URL(window.location.pathname, window.location.origin).toString()
          : undefined,
    },
  } : null);

  const loadMix = useCallback(async () => {
    if (!mixId) return;
    const hasCache = trackMixCache.has(mixId);
    if (!hasCache) {
      setLoading(true);
    }
    setError(false);

    try {
      const { mix: mixInfo, tracks: mixTracks } = await getMix(mixId);
      const appTracks = filterAudioTracks(
        mixTracks.map((track, index) => ({
          ...tidalTrackToAppTrack(track),
          id: `mix-${mixId}-${track.id}-${index}`,
        })),
      );

      setMix(mixInfo);
      setTracks(appTracks);
      setError(!mixInfo && appTracks.length === 0);
      
      if (mixInfo && appTracks.length > 0) {
        trackMixCache.set(mixId, { mix: mixInfo, tracks: appTracks });
        persistTrackMixCache();
      }
    } catch (loadError) {
      console.error("Failed to load mix:", loadError);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [mixId]);

  useEffect(() => {
    if (!mixId || fetchedRef.current === mixId) return;
    fetchedRef.current = mixId;
    void loadMix();
  }, [loadMix, mixId]);

  if (error || (!loading && !mix && tracks.length === 0)) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-4">
        <AlertCircle className="h-12 w-12 text-muted-foreground" />
        <p className="text-lg font-medium text-muted-foreground">Failed to load mix</p>
        <Button variant="outline" onClick={() => void loadMix()} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      </div>
    );
  }

  const resolvedTitle = pageTitle || "Track Mix";
  const resolvedSubtitle = pageSubtitle;
  const resolvedDescription = pageDescription;

  const isCurrentMix = currentTrack && tracks.some((track) => track.id === currentTrack.id);

  const handleShareMix = async () => {
    const url = window.location.href;
    setSharePending(true);

    try {
      await copyPlainTextToClipboard(url);
      toast.success("Mix link copied to clipboard");
    } finally {
      setSharePending(false);
    }
  };

  return (
    <PageTransition>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="page-shell">
        <DetailHero
          artworkUrl={coverUrl}
          label="Mix"
          title={resolvedTitle}
          body={
            <>
              {resolvedSubtitle ? <p>{resolvedSubtitle}</p> : null}
              {resolvedDescription ? <p className="mt-2">{resolvedDescription}</p> : null}
            </>
          }
          meta={
            <>
              <span className="detail-chip">
                <span>Tracks</span>
                <strong>{tracks.length}</strong>
              </span>
              {tracks.length > 0 ? (
                <span className="detail-chip">
                  <span>Runtime</span>
                  <strong>{getTotalDuration(tracks)}</strong>
                </span>
              ) : null}
            </>
          }
        />

        <DetailActionBar columns={3} className="grid-cols-1 md:grid-cols-none">
          <Button
            variant="secondary"
            className={DETAIL_ACTION_BUTTON_CLASS}
            onClick={() => {
              if (isCurrentMix) togglePlay();
              else if (tracks.length > 0) play(tracks[0], tracks);
            }}
          >
            {isCurrentMix && isPlaying ? (
              <Pause className="hero-action-icon mr-2 h-4 w-4 fill-current" />
            ) : (
              <Play className="hero-action-icon mr-2 h-4 w-4 fill-current" />
            )}
            <span className="hero-action-label relative z-10">Play</span>
          </Button>
          <Button
            variant="secondary"
            className={DETAIL_ACTION_BUTTON_CLASS}
            onClick={() => {
              if (tracks.length === 0) return;
              const queue = [...tracks].sort(() => Math.random() - 0.5);
              play(queue[0], queue);
            }}
          >
            <Shuffle className="hero-action-icon mr-2 h-4 w-4" />
            <span className="hero-action-label relative z-10">Shuffle</span>
          </Button>
          <Button variant="secondary" className={DETAIL_ACTION_BUTTON_CLASS} onClick={() => void handleShareMix()} disabled={sharePending}>
            <Share className="hero-action-icon mr-2 h-4 w-4" />
            <span className="hero-action-label relative z-10">Share</span>
          </Button>
        </DetailActionBar>

        {loading ? (
          <section className="border border-white/10 bg-white/[0.02] p-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-3 px-4 border-b border-white/[0.02]">
                <div className="w-6 h-5 rounded bg-white/[0.04] animate-pulse flex items-center justify-center text-xs text-white/20">{i + 1}</div>
                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <div className="h-4 rounded bg-white/[0.07] animate-pulse" style={{ width: `${55 + i * 4}%`, maxWidth: "260px" }} />
                  <div className="h-3 rounded bg-white/[0.04] animate-pulse" style={{ width: `${35 + i * 2}%`, maxWidth: "140px" }} />
                </div>
                <div className="w-10 h-3.5 rounded bg-white/[0.04] animate-pulse shrink-0" />
              </div>
            ))}
          </section>
        ) : tracks.length > 0 ? (
          <section className="border border-white/10 bg-white/[0.02]">
            <VirtualizedTrackList
              items={tracks}
              getItemKey={(track, index) => `${track.id}-${index}`}
              rowHeight={86}
              renderRow={(track, index) => {
                const isCurrent = isSameTrack(currentTrack, track);

                return (
                  <TrackContextMenu key={`${track.id}-${index}`} track={track} tracks={tracks} touchMenuMode="swipe-left">
                    <TrackListRow
                      dragHandleLabel={`Drag ${track.title} to a playlist`}
                      index={index}
                      isCurrent={isCurrent}
                      isLiked={isLiked(track.id)}
                      isPlaying={isPlaying}
                      onDragHandleStart={(event) => {
                        startPlaylistDrag(event.dataTransfer, {
                          label: track.title,
                          source: "track",
                          tracks: [track],
                        });
                      }}
                      onPlay={() => play(track, tracks)}
                      onToggleLike={() => toggleLike(track)}
                      track={track}
                    />
                  </TrackContextMenu>
                );
              }}
            />
          </section>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">No tracks found for this mix.</p>
        )}
      </motion.div>
    </PageTransition>
  );
}
