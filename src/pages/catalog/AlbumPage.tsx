import { useParams, useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Track } from "@/types/music";
import { getTotalDuration, cn } from "@/lib/utils/utils";
import { PANEL_SURFACE_CLASS } from "@/components/ui/surfaceStyles";
import { filterAudioTracks, getAlbumWithTracks, searchAlbumTracksByName, getTidalImageUrl, tidalTrackToAppTrack, hexToHsl } from "@/lib/api/musicApi";
import { getQobuzAlbumWithTracks, qobuzTrackToAppTrack, searchQobuzAlbums } from "@/lib/api/qobuzCatalogApi";
import { usePlayer } from "@/contexts/PlayerContext";
import { useAuth } from "@/contexts/AuthContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { DetailActionBar, DETAIL_ACTION_BUTTON_CLASS, DETAIL_PRIMARY_ACTION_BUTTON_CLASS } from "@/components/detail/DetailActionBar";
import { DetailHero } from "@/components/detail/DetailHero";
import { TrackListRow } from "@/components/detail/TrackListRow";
import { Play, Pause, Shuffle, Heart, AlertCircle, RefreshCw, Share, Download } from "@/lib/icons/lucide-wrapper";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/layout/PageTransition";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { AlbumContextMenu } from "@/components/context-menu/AlbumContextMenu";
import { ArtistsLink } from "@/components/artist/ArtistsLink";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { downloadTracks } from "@/lib/audio/downloadHelpers";
import { copyPlainTextToClipboard, getTrackShareIdentifier } from "@/lib/ui/mediaNavigation";
import { VirtualizedTrackList } from "@/components/track/VirtualizedTrackList";
import { usePageMetadata } from "@/hooks/ui/usePageMetadata";
import { startPlaylistDrag } from "@/lib/playlist/playlistDrag";
import { getReleaseYear } from "@/lib/utils/releaseDates";
import { isSameTrack } from "@/lib/track/trackIdentity";
import { getPreloadedAlbumSnapshot } from "@/lib/track/trackContextPreload";
import { useTrackSelectionShortcutsContext } from "@/contexts/TrackSelectionShortcutsContext";

export default function AlbumPage() {
  const { setActiveScope } = useTrackSelectionShortcutsContext();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayer();
  const { user } = useAuth();
  const { downloadFormat } = useSettings();
  const { isSaved, toggleSavedAlbum } = useSavedAlbums();
  const { isLiked, toggleLike } = useLikedSongs();

  const urlTitle = searchParams.get("title") || "";
  const urlArtist = searchParams.get("artist") || "";
  const sharedTrackId = searchParams.get("trackId");
  const qobuzAlbumId = id?.startsWith("qobuz-") ? id.replace(/^qobuz-/, "") : null;
  const tidalAlbumId = id && !qobuzAlbumId ? parseInt(id.replace("tidal-", "")) : null;
  const preloadedAlbumSnapshot = useMemo(
    () => getPreloadedAlbumSnapshot(location.pathname, Number.isFinite(tidalAlbumId) ? tidalAlbumId : null),
    [location.pathname, tidalAlbumId],
  );

  const [tracks, setTracks] = useState<Track[]>(() => preloadedAlbumSnapshot?.tracks ?? []);
  const [albumInfo, setAlbumInfo] = useState<{
    id?: number | string;
    title: string;
    artist: string;
    artistId?: number;
    coverUrl: string;
    year: number | null;
    canvasColor: string;
  } | null>(() => {
    if (preloadedAlbumSnapshot) {
      return preloadedAlbumSnapshot.albumInfo;
    }

    if (location.state?.albumInfo) {
      return {
        id: tidalAlbumId || undefined,
        title: location.state.albumInfo.title,
        artist: location.state.albumInfo.artist,
        artistId: location.state.albumInfo.artistId,
        coverUrl: location.state.albumInfo.coverUrl,
        year: null,
        canvasColor: "220 70% 55%",
      };
    }

    return null;
  });
  const resolvedNumericAlbumId = useMemo(() => {
    if (tidalAlbumId) return tidalAlbumId;
    if (typeof albumInfo?.id === "number") return albumInfo.id;
    if (typeof albumInfo?.id === "string") {
      const match = albumInfo.id.match(/^qobuz-(\d+)$/);
      if (match) return parseInt(match[1], 10);
      const directNum = parseInt(albumInfo.id.replace(/^(qobuz-|tidal-)/, ""), 10);
      if (Number.isFinite(directNum) && !Number.isNaN(directNum)) return directNum;
    }
    return null;
  }, [tidalAlbumId, albumInfo?.id]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(() => !preloadedAlbumSnapshot || preloadedAlbumSnapshot.tracks.length === 0);
  const [isDownloading, setIsDownloading] = useState(false);
  const fetchedRef = useRef<string>(preloadedAlbumSnapshot && preloadedAlbumSnapshot.tracks.length > 0 && id ? id : "");
  const sharedTrackScrollRef = useRef<string | null>(null);
  const isCurrentAlbum = currentTrack ? tracks.some((track) => isSameTrack(currentTrack, track)) : false;
  const albumIsSaved = resolvedNumericAlbumId ? isSaved(resolvedNumericAlbumId) : false;

  usePageMetadata(albumInfo ? {
    title: `${albumInfo.title} | Listen on Knobb`,
    description: `Listen to ${albumInfo.title} by ${albumInfo.artist} on Knobb. ${tracks.length > 0 ? `${tracks.length} tracks ready to play.` : ""} High-quality audio discovery and archives.`,
    image: albumInfo.coverUrl || undefined,
    imageAlt: `${albumInfo.title} album cover`,
    twitterCard: "summary",
    type: "music.album",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "MusicAlbum",
      name: albumInfo.title,
      byArtist: {
        "@type": "MusicGroup",
        name: albumInfo.artist,
      },
      datePublished: albumInfo.year ? String(albumInfo.year) : undefined,
      image: albumInfo.coverUrl || undefined,
      numTracks: tracks.length || undefined,
      url: typeof window !== "undefined" ? window.location.href : undefined,
      description: `Stream ${albumInfo.title} by ${albumInfo.artist} on Knobb.`,
    },
  } : null);

  const loadAlbum = useCallback(() => {
    if ((!tidalAlbumId && !qobuzAlbumId) || !id) return;
    fetchedRef.current = id;
    setLoading(true);
    setError(false);

    (async () => {
      try {
        if (qobuzAlbumId) {
          const resolveQobuzAlbumFromSearch = async () => {
            const query = [urlArtist, urlTitle].filter(Boolean).join(" ").trim();
            const matches = query ? await searchQobuzAlbums(query, 8).catch(() => []) : [];
            const normalizedTitle = urlTitle.trim().toLowerCase();
            const normalizedArtist = urlArtist.trim().toLowerCase();

            return matches.find((candidate) =>
              String(candidate.id) === qobuzAlbumId ||
              String(candidate.sourceId) === qobuzAlbumId ||
              (
                normalizedTitle &&
                candidate.title.trim().toLowerCase() === normalizedTitle &&
                (
                  !normalizedArtist ||
                  candidate.artist?.name.toLowerCase() === normalizedArtist ||
                  candidate.artists?.some((artist) => artist.name.toLowerCase() === normalizedArtist)
                )
              ),
            );
          };

          const preResolvedAlbum = (urlTitle || urlArtist) ? await resolveQobuzAlbumFromSearch() : null;
          let { album, tracks: albumTracks } = await getQobuzAlbumWithTracks(
            preResolvedAlbum?.sourceId || preResolvedAlbum?.id || qobuzAlbumId,
          );

          if (albumTracks.length === 0 && !preResolvedAlbum && (urlTitle || urlArtist)) {
            const matchedAlbum = await resolveQobuzAlbumFromSearch();

            if (matchedAlbum) {
              const fallbackResult = await getQobuzAlbumWithTracks(matchedAlbum.sourceId || matchedAlbum.id);
              album = fallbackResult.album || matchedAlbum;
              albumTracks = fallbackResult.tracks;
            }
          }
          const appTracks = filterAudioTracks(albumTracks.map((track) => qobuzTrackToAppTrack(track)));
          setTracks(appTracks);

          const title = album?.title || urlTitle || appTracks[0]?.album || "Unknown Album";
          const artist = album?.artists?.map((a) => a.name).join(", ")
            || album?.artist?.name
            || urlArtist
            || appTracks[0]?.artist
            || "Unknown";
          const artistId = album?.artist?.id || appTracks[0]?.artistId;
          const cover = album?.cover || appTracks[0]?.coverUrl || "/placeholder.svg";
          const year = getReleaseYear(album?.releaseDate, appTracks[0]?.year) || null;

          setAlbumInfo({
            id: `qobuz-${album?.sourceId || qobuzAlbumId}`,
            title,
            artist,
            artistId,
            coverUrl: cover,
            year,
            canvasColor: appTracks[0]?.canvasColor || "220 70% 55%",
          });
          return;
        }

        const { album, tracks: albumTracks } = await getAlbumWithTracks(tidalAlbumId);

        const knownTitle = album?.title || urlTitle;
        const knownArtist = album?.artists?.map((a) => a.name).join(", ")
          || album?.artist?.name
          || urlArtist;

        let finalTracks = albumTracks;
        if (finalTracks.length === 0 && knownTitle) {
          finalTracks = await searchAlbumTracksByName(knownTitle, knownArtist);
        }

        const appTracks = filterAudioTracks(finalTracks.map(t => tidalTrackToAppTrack(t)));
        setTracks(appTracks);

        const title = album?.title || urlTitle || finalTracks[0]?.album?.title || "Unknown Album";
        const artist = knownArtist
          || finalTracks[0]?.artists?.map((a) => a.name).join(", ")
          || finalTracks[0]?.artist?.name
          || "Unknown";
        const artistId = album?.artist?.id || finalTracks[0]?.artist?.id;
        const cover = album?.cover || finalTracks[0]?.album?.cover || "";
        const year = getReleaseYear(album?.releaseDate, appTracks[0]?.year) || null;
        const color = album?.vibrantColor ? hexToHsl(album.vibrantColor) : appTracks[0]?.canvasColor || "220 70% 55%";

        setAlbumInfo({
          id: tidalAlbumId ?? undefined,
          title,
          artist,
          artistId,
          coverUrl: getTidalImageUrl(cover, "750x750"),
          year,
          canvasColor: color,
        });
      } catch (e) {
        console.error("Failed to load album:", e);
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, qobuzAlbumId, tidalAlbumId, urlArtist, urlTitle]);

  useEffect(() => {
    if (fetchedRef.current !== id) loadAlbum();
  }, [id, loadAlbum]);

  useEffect(() => {
    if (!sharedTrackId || tracks.length === 0 || sharedTrackScrollRef.current === sharedTrackId) return;

    const target = document.getElementById(`track-${sharedTrackId}`);
    if (!target) return;

    sharedTrackScrollRef.current = sharedTrackId;
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [sharedTrackId, tracks]);

  const handleShareAlbum = useCallback(async () => {
    const url = window.location.href;
    await copyPlainTextToClipboard(url);
    toast.success("Album link copied to clipboard");
  }, []);

  const handleToggleSavedAlbum = useCallback(async () => {
    if (!resolvedNumericAlbumId || !albumInfo) return;
    if (!user) {
      const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      navigate("/auth", { state: { from } });
      return;
    }

    const success = await toggleSavedAlbum({
      albumId: resolvedNumericAlbumId,
      albumTitle: albumInfo.title,
      albumArtist: albumInfo.artist,
      albumCoverUrl: albumInfo.coverUrl || tracks[0]?.coverUrl || null,
      albumYear: albumInfo.year || null,
    });

    if (!success) {
      toast.error("Failed to update album library");
      return;
    }

    toast.success(
      albumIsSaved
        ? `Removed ${albumInfo.title} from your library`
        : `Saved ${albumInfo.title} to your library`
    );
  }, [albumInfo, albumIsSaved, navigate, resolvedNumericAlbumId, toggleSavedAlbum, tracks, user]);

  const handleDownloadAlbum = useCallback(async () => {
    if (!albumInfo || tracks.length === 0 || isDownloading) return;
    const confirmed = window.confirm(`Download all ${tracks.length} tracks from "${albumInfo.title}"?`);
    if (!confirmed) return;

    setIsDownloading(true);
    toast.info(`Downloading ${albumInfo.title}...`);

    try {
      const quality = downloadFormat === "flac" ? "LOSSLESS" : "HIGH";
      const result = await downloadTracks(tracks, quality, {
        title: albumInfo.title,
        albumArtist: albumInfo.artist,
        coverUrl: albumInfo.coverUrl || tracks[0]?.coverUrl || null,
        year: albumInfo.year || null,
        collectionType: "album",
      });

      if (result.successCount === result.total) {
        toast.success(`Downloaded ${albumInfo.title}`);
        return;
      }

      if (result.successCount > 0) {
        toast.warning(`Downloaded ${result.successCount} of ${result.total} tracks from ${albumInfo.title}`);
        return;
      }

      toast.error(`Failed to download ${albumInfo.title}`);
    } finally {
      setIsDownloading(false);
    }
  }, [albumInfo, downloadFormat, isDownloading, tracks]);

  const albumShortcutScope = useMemo(() => (
    !albumInfo
      ? null
      : {
          id: `album:${resolvedNumericAlbumId ?? albumInfo.title}`,
          selectedCount: 0,
          selectAll: () => undefined,
          clearSelection: () => undefined,
          deleteSelection: () => undefined,
          collectionActions: {
            download: () => void handleDownloadAlbum(),
            play: () => {
              if (isCurrentAlbum) {
                togglePlay();
                return;
              }
              if (tracks.length > 0) {
                play(tracks[0], tracks);
              }
            },
            share: () => void handleShareAlbum(),
            shuffle: () => {
              if (tracks.length === 0) return;
              const shuffled = [...tracks].sort(() => Math.random() - 0.5);
              play(shuffled[0], shuffled);
            },
            toggleSaved: () => void handleToggleSavedAlbum(),
          },
        }
  ), [
    albumInfo,
    handleDownloadAlbum,
    handleShareAlbum,
    handleToggleSavedAlbum,
    isCurrentAlbum,
    play,
    resolvedNumericAlbumId,
    togglePlay,
    tracks,
  ]);

  useEffect(() => {
    if (!albumShortcutScope) {
      setActiveScope(null);
      return;
    }

    setActiveScope(albumShortcutScope);

    return () => {
      setActiveScope(null);
    };
  }, [albumShortcutScope, setActiveScope]);

  const activateAlbumShortcutScope = useCallback(() => {
    if (!albumShortcutScope) return;
    setActiveScope(albumShortcutScope);
  }, [albumShortcutScope, setActiveScope]);

  if (error && !albumInfo) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <AlertCircle className="w-12 h-12 text-muted-foreground" />
        <div className="text-center space-y-1">
          <p className="text-white text-lg font-bold">Failed to load album</p>
          <p className="text-muted-foreground text-sm">There was a problem reaching the music servers.</p>
        </div>
        <Button variant="outline" onClick={loadAlbum} className="mt-2 gap-2 rounded-full px-6">
          <RefreshCw className="w-4 h-4" /> Try again
        </Button>
      </div>
    );
  }

  const resolvedAlbumInfo = albumInfo ?? {
    title: urlTitle || "Album",
    artist: urlArtist || "Unknown Artist",
    artistId: undefined,
    coverUrl: tracks[0]?.coverUrl || "/placeholder.svg",
    year: null,
    canvasColor: tracks[0]?.canvasColor || "220 70% 55%",
  };

  return (
    <PageTransition>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="page-shell"
        onFocusCapture={activateAlbumShortcutScope}
        onPointerDownCapture={activateAlbumShortcutScope}
      >
        <DetailHero
          accentColor={resolvedAlbumInfo.canvasColor}
          artworkUrl={resolvedAlbumInfo.coverUrl || "/placeholder.svg"}
          className="album-detail-hero"
          artworkWrapper={(artwork) => (
            <AlbumContextMenu
              albumId={resolvedAlbumInfo.id}
              title={resolvedAlbumInfo.title}
              artist={resolvedAlbumInfo.artist}
              artistId={resolvedAlbumInfo.artistId}
              coverUrl={resolvedAlbumInfo.coverUrl}
              year={resolvedAlbumInfo.year}
            >
              {artwork}
            </AlbumContextMenu>
          )}
          dragPayload={tracks.length > 0 ? {
            label: resolvedAlbumInfo.title,
            source: "album",
            tracks,
          } : undefined}
          label="Album"
          title={resolvedAlbumInfo.title}
          body={(
            <div className="flex items-center gap-2">
              <ArtistsLink
                name={resolvedAlbumInfo.artist}
                artists={[{ id: resolvedAlbumInfo.artistId, name: resolvedAlbumInfo.artist }]}
                className="text-sm font-semibold text-foreground/90 hover:underline"
              />
            </div>
          )}
          meta={(tracks.length > 0 || resolvedAlbumInfo.year !== null) && (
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
              {resolvedAlbumInfo.year ? (
                <span className="detail-chip">
                  <span>Year</span>
                  <strong>{resolvedAlbumInfo.year}</strong>
                </span>
              ) : null}
            </>
          )}
        />

        <DetailActionBar columns={5}>
          <Button
            variant="secondary"
            className={DETAIL_PRIMARY_ACTION_BUTTON_CLASS}
            onClick={() => {
              if (isCurrentAlbum) togglePlay();
              else if (tracks.length) play(tracks[0], tracks);
            }}
          >
            {isCurrentAlbum && isPlaying ? (
              <Pause className="hero-action-icon w-4 h-4 mr-2 fill-current" />
            ) : (
              <Play className="hero-action-icon w-4 h-4 mr-2 fill-current" />
            )}
            <span className="hero-action-label relative z-10">Play</span>
          </Button>
          <Button
            variant="secondary"
            className={DETAIL_ACTION_BUTTON_CLASS}
            onClick={() => {
              if (tracks.length === 0) return;
              const shuffled = [...tracks].sort(() => Math.random() - 0.5);
              play(shuffled[0], shuffled);
            }}
          >
            <Shuffle className="hero-action-icon w-4 h-4 mr-2" />
            <span className="hero-action-label relative z-10">Shuffle</span>
          </Button>
          <Button
            variant="secondary"
            className={DETAIL_ACTION_BUTTON_CLASS}
            onClick={() => void handleDownloadAlbum()}
            disabled={tracks.length === 0 || isDownloading}
          >
            <Download className="hero-action-icon w-4 h-4 mr-2" />
            <span className="hero-action-label relative z-10">{isDownloading ? "Downloading..." : "Download"}</span>
          </Button>
          <Button variant="secondary" className={DETAIL_ACTION_BUTTON_CLASS} onClick={handleToggleSavedAlbum}>
            <Heart className={`hero-action-icon w-4 h-4 mr-2 ${albumIsSaved ? "fill-current text-[hsl(var(--player-waveform))] group-hover:text-[hsl(var(--dynamic-accent-foreground))]" : ""}`} />
            <span className="hero-action-label relative z-10">{albumIsSaved ? "Saved" : "Add"}</span>
          </Button>
          <Button variant="secondary" className={DETAIL_ACTION_BUTTON_CLASS} onClick={handleShareAlbum}>
            <Share className="hero-action-icon w-4 h-4 mr-2" />
            <span className="hero-action-label relative z-10">Share</span>
          </Button>
        </DetailActionBar>

        {loading && tracks.length === 0 ? (
          <section className={cn("page-panel overflow-hidden border border-white/[0.04] p-3", PANEL_SURFACE_CLASS)}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-3 px-4 border-b border-white/[0.02]">
                <div className="w-6 h-5 rounded bg-white/[0.04] animate-pulse flex items-center justify-center text-xs text-white/20">{i + 1}</div>
                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <div className="h-4 rounded bg-white/[0.07] animate-pulse" style={{ width: `${55 + i * 5}%`, maxWidth: "260px" }} />
                  <div className="h-3 rounded bg-white/[0.04] animate-pulse" style={{ width: `${35 + i * 3}%`, maxWidth: "140px" }} />
                </div>
                <div className="w-10 h-3.5 rounded bg-white/[0.04] animate-pulse shrink-0" />
              </div>
            ))}
          </section>
        ) : tracks.length > 0 ? (
          <section className={cn("page-panel overflow-hidden border border-white/[0.04]", PANEL_SURFACE_CLASS)}>
            <VirtualizedTrackList
              items={tracks}
              getItemKey={(track) => track.id}
              rowHeight={86}
              className="content-visibility-list"
              renderRow={(track, i) => {
                const isCurrent = isSameTrack(currentTrack, track);
                const trackShareId = getTrackShareIdentifier(track);
                const isSharedTrack = sharedTrackId !== null && sharedTrackId === trackShareId;
                return (
                  <TrackContextMenu key={track.id} track={track} tracks={tracks} touchMenuMode="swipe-left">
                    <TrackListRow
                      id={trackShareId ? `track-${trackShareId}` : undefined}
                      className={isSharedTrack && !isCurrent ? "bg-[hsl(var(--player-waveform)/0.1)]" : undefined}
                      dragHandleLabel={`Drag ${track.title} to a playlist`}
                      index={i}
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
          <div className="flex flex-col items-center justify-center py-20 gap-3 border border-dashed border-white/10 rounded-[var(--panel-radius)]">
            <AlertCircle className="w-10 h-10 text-muted-foreground/40" />
            <div className="text-center">
              <p className="text-white font-bold text-lg">No audio tracks found</p>
              <p className="text-muted-foreground text-sm max-w-xs mx-auto">This album might only contain video content or is temporarily unavailable.</p>
            </div>
            <Button variant="outline" onClick={loadAlbum} className="mt-4 gap-2 rounded-full px-6">
              <RefreshCw className="w-4 h-4" /> Retry search
            </Button>
          </div>
        )}
      </motion.div>
    </PageTransition>
  );
}
