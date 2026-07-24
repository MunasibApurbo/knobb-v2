import {
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { getTidalImageUrl } from "@/lib/api/musicApiTransforms";
import { cn } from "@/lib/utils/utils";
import { PANEL_SURFACE_CLASS } from "@/components/ui/surfaceStyles";
import type { TidalAlbum } from "@/lib/api/musicApiTypes";
import { useArtistPageData } from "@/hooks/data/useArtistPageData";
import { useResolvedArtistImage } from "@/hooks/media/useResolvedArtistImage";
import { usePlayer } from "@/contexts/PlayerContext";
import { useAuth } from "@/contexts/AuthContext";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { Play, Pause, Shuffle, Heart, Share, Music, ChevronLeft, ChevronRight, RefreshCw } from "@/lib/icons/lucide-wrapper";
import { ArtistContextMenu } from "@/components/context-menu/ArtistContextMenu";
import { ArtistGridArtistCard } from "@/components/artist-grid/ArtistGridArtistCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArtistCard } from "@/components/artist/ArtistCard";
import { TrackContextMenu } from "@/components/context-menu/TrackContextMenu";
import { VirtualizedTrackList } from "@/components/track/VirtualizedTrackList";
import { HomeAlbumCard } from "@/components/home/HomeMediaCards";
import { DetailActionBar, DETAIL_ACTION_BUTTON_CLASS, DETAIL_PRIMARY_ACTION_BUTTON_CLASS } from "@/components/detail/DetailActionBar";
import { DetailHero } from "@/components/detail/DetailHero";
import { TrackListRow } from "@/components/detail/TrackListRow";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { Track } from "@/types/music";
import { buildArtistMixPath, copyPlainTextToClipboard } from "@/lib/ui/mediaNavigation";
import { useSettings } from "@/contexts/SettingsContext";
import { useResponsiveMediaCardCount } from "@/hooks/ui/useResponsiveMediaCardCount";
import { useCarousel } from "@/hooks/ui/useCarousel";
import type { HomeAlbum } from "@/hooks/data/useHomeFeeds";
import { PageTransition } from "@/components/layout/PageTransition";
import { usePageMetadata } from "@/hooks/ui/usePageMetadata";
import { useHoverCapablePointer, useTouchCapableDevice } from "@/lib/utils/performanceProfile";
import { startPlaylistDrag } from "@/lib/playlist/playlistDrag";
import { isTouchTabletViewport as isTouchTabletViewportWidthClass } from "@/lib/utils/touchTabletViewport";
import { isSameTrack } from "@/lib/track/trackIdentity";
import { CarouselSection } from "@/components/carousel/CarouselSection";
import { getArtistGridSheetEditUrl } from "@/lib/api/unreleasedArchiveApi";

type PlayTrackHandler = ReturnType<typeof usePlayer>["play"];
type IsTrackLikedHandler = ReturnType<typeof useLikedSongs>["isLiked"];
type ToggleLikeHandler = ReturnType<typeof useLikedSongs>["toggleLike"];
type BioLinkType = "artist" | "album" | "track" | "playlist";

const BIO_LINK_TYPES: BioLinkType[] = ["artist", "album", "track", "playlist"];

function ArtistSectionHeader({
  title,
  showPager,
  onPageBack,
  onPageForward,
  canPageBack,
  canPageForward,
  onViewAll,
  viewAllLabel = "See More",
}: {
  title: string;
  showPager?: boolean;
  onPageBack?: () => void;
  onPageForward?: () => void;
  canPageBack?: boolean;
  canPageForward?: boolean;
  onViewAll?: () => void;
  viewAllLabel?: string;
}) {
  return (
    <div className="artist-page-header home-section-header hover-desaturate-meta flex items-center justify-between">
      <h2 className="home-section-title text-white">{title}</h2>
      <div className="home-section-actions flex items-center gap-2">
        {showPager && (
          <>
            <button
              type="button"
              onClick={onPageBack}
              disabled={!canPageBack}
              className="home-section-icon-button"
              aria-label={`Previous ${title}`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onPageForward}
              disabled={!canPageForward}
              className="home-section-icon-button"
              aria-label={`Next ${title}`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="home-section-view-all"
          >
            {viewAllLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function isVisibleShelfItemPriority(
  currentPage: number,
  pageSize: number,
  itemIndex: number,
) {
  const visibleStart = currentPage * pageSize;
  const visibleEnd = visibleStart + pageSize;

  return itemIndex >= visibleStart && itemIndex < visibleEnd;
}

function stripArtistBioMarkup(value: string) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\[wimpLink[^\]]*\]/gi, "")
    .replace(/\[(artist|album|track|playlist):[^\]]+\]/gi, "")
    .replace(/\[\/wimpLink\]/gi, "")
    .replace(/\[\/(artist|album|track|playlist)\]/gi, "")
    .replace(/\[\[(.*?)\|(.*?)\]\]/g, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeArtistBio(value: string) {
  return stripArtistBioMarkup(value);
}

function parseWimpLinkAttributes(value: string) {
  for (const type of BIO_LINK_TYPES) {
    const match = value.match(new RegExp(`${type}Id="([^"]+)"`, "i"));
    if (match?.[1]) {
      return { type, id: match[1] };
    }
  }

  return null;
}

function normalizeArtistBioToHtml(value: string) {
  if (!value) return "";

  let parsed = value;

  parsed = parsed.replace(/\[wimpLink ([^\]]+)\]([\s\S]*?)\[\/wimpLink\]/gi, (_match, attrs, label) => {
    const resolved = parseWimpLinkAttributes(String(attrs));
    if (!resolved) return String(label);
    return `<a data-bio-type="${resolved.type}" data-bio-id="${resolved.id}">${label}</a>`;
  });

  parsed = parsed.replace(
    /\[(artist|album|track|playlist):([^\]]+)\]([\s\S]*?)\[\/\1\]/gi,
    (_match, type, id, label) => `<a data-bio-type="${String(type).toLowerCase()}" data-bio-id="${id}">${label}</a>`,
  );

  parsed = parsed.replace(
    /\[\[(.*?)\|(.*?)\]\]/g,
    (_match, label, id) => `<a data-bio-type="artist" data-bio-id="${id}">${label}</a>`,
  );

  return parsed.replace(/\n/g, "<br />");
}

function renderArtistBioContent(
  value: string,
  onInternalLinkClick: (type: BioLinkType, id: string, label: string) => void,
): ReactNode[] {
  if (!value) return [];
  if (typeof window === "undefined") return [sanitizeArtistBio(value)];

  const html = normalizeArtistBioToHtml(value);
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return [sanitizeArtistBio(value)];

  const renderNodes = (nodes: Node[], keyPrefix: string): ReactNode[] =>
    nodes.map((node, index) => {
      const key = `${keyPrefix}-${index}`;

      if (node.nodeType === 3) {
        return node.textContent;
      }

      if (node.nodeType !== 1) {
        return null;
      }

      const element = node as HTMLElement;
      const children = renderNodes(Array.from(element.childNodes), key);
      const tagName = element.tagName.toLowerCase();

      if (tagName === "br") {
        return <br key={key} />;
      }

      if (tagName === "a") {
        const bioType = element.getAttribute("data-bio-type") as BioLinkType | null;
        const bioId = element.getAttribute("data-bio-id");
        const label = element.textContent?.trim() || "";
        const href = element.getAttribute("href");

        if (bioType && bioId) {
          return (
            <button
              key={key}
              type="button"
              className="cursor-pointer text-left text-[#f3a79f] underline underline-offset-4 transition-colors hover:text-white"
              onClick={() => onInternalLinkClick(bioType, bioId, label)}
            >
              {children}
            </button>
          );
        }

        if (href) {
          return (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-[#f3a79f] underline underline-offset-4 transition-colors hover:text-white"
            >
              {children}
            </a>
          );
        }
      }

      if (tagName === "strong" || tagName === "b") {
        return <strong key={key}>{children}</strong>;
      }

      if (tagName === "em" || tagName === "i") {
        return <em key={key}>{children}</em>;
      }

      if (tagName === "p") {
        return <p key={key}>{children}</p>;
      }

      return <span key={key}>{children}</span>;
    });

  return renderNodes(Array.from(root.childNodes), "bio");
}

function mapArtistAlbumToHomeAlbum(album: TidalAlbum): HomeAlbum {
  const artistName = album.artists?.map((artist) => artist.name).filter(Boolean).join(", ")
    || album.artist?.name
    || "Various Artists";

  return {
    id: album.sourceId || album.id,
    title: album.title,
    artist: artistName,
    artistId: album.artist?.id ?? album.artists?.[0]?.id,
    coverUrl: album.cover ? getTidalImageUrl(album.cover, "750x750") : "/placeholder.svg",
    releaseDate: album.releaseDate,
    source: "qobuz",
  };
}

function ArtistTrackSection({
  title,
  tracks,
  currentTrack,
  isPlaying,
  play,
  isLiked,
  toggleLike,
  initialVisibleCount,
  showAll,
  onToggleShowAll,
}: {
  title: string;
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  play: PlayTrackHandler;
  isLiked: IsTrackLikedHandler;
  toggleLike: ToggleLikeHandler;
  initialVisibleCount: number;
  showAll: boolean;
  onToggleShowAll: () => void;
}) {
  if (tracks.length === 0) {
    return null;
  }

  const displayedTracks = showAll ? tracks : tracks.slice(0, initialVisibleCount);

  return (
    <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden", PANEL_SURFACE_CLASS)}>
      <div className="artist-page-header home-section-header hover-desaturate-meta flex items-center justify-between px-4 pt-6 pb-2 md:px-6">
        <h2 className="home-section-title text-white">{title}</h2>
        {tracks.length > initialVisibleCount && (
          <div className="home-section-actions flex items-center gap-2">
            <button
              type="button"
              className="home-section-view-all"
              onClick={onToggleShowAll}
            >
              {showAll ? "See Less" : "See More"}
            </button>
          </div>
        )}
      </div>
      <VirtualizedTrackList
        items={displayedTracks}
        getItemKey={(track) => track.id}
        rowHeight={86}
        renderRow={(track, i) => {
          const isCurrent = isSameTrack(currentTrack, track);

          return (
            <TrackContextMenu key={track.id} track={track} tracks={tracks} touchMenuMode="swipe-left">
              <TrackListRow
                className="h-[86px]"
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
  );
}

export default function ArtistPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const artistName = searchParams.get("name") || "";
  const routeArtistId = useMemo(() => {
    const parsed = Number.parseInt((id || "").replace(/^(qobuz-|tidal-|ytm-)/, ""), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [id]);
  const navigate = useNavigate();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayer();
  const { cardSize } = useSettings();
  const touchCapable = useTouchCapableDevice();
  const hasHoverCapablePointer = useHoverCapablePointer();
  const { containerRef, collapsedCount: initialVisibleCount } = useResponsiveMediaCardCount(cardSize);
  const carousel = useCarousel(initialVisibleCount);
  const denseArtistShelf = initialVisibleCount >= 6;
  const { user } = useAuth();
  const { isFavorite, toggleFavorite } = useFavoriteArtists();
  const { isLiked, toggleLike } = useLikedSongs();
  const { isSaved: isAlbumSaved, toggleSavedAlbum } = useSavedAlbums();
  const {
    albums,
    artist,
    artistGridArchives = [],
    artistVideos = [],
    bio,
    loading,
    relatedArtists,
    setShowAllTracks,
    showAllTracks,
    singlesAndEps,
    topTracks,
    tracksLoading,
    albumsLoading,
  } = useArtistPageData({ artistName, id, includeRadio: false });
  const hasAnyData = topTracks.length > 0 || albums.length > 0 || singlesAndEps.length > 0 || (relatedArtists && relatedArtists.length > 0);
  const showSkeleton = loading && !hasAnyData;
  const [bioDialogOpen, setBioDialogOpen] = useState(false);
  const viewportWidth = typeof window === "undefined" ? 1440 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 900 : window.innerHeight;
  const screenWidth = typeof window === "undefined"
    ? viewportWidth
    : window.screen?.availWidth || window.screen?.width || viewportWidth;
  const screenHeight = typeof window === "undefined"
    ? viewportHeight
    : window.screen?.availHeight || window.screen?.height || viewportHeight;
  const useDesktopArtistShelfPaging = isTouchTabletViewportWidthClass({
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    touchCapable,
    hasHoverCapablePointer,
  });

  useEffect(() => {
    setBioDialogOpen(false);
  }, [artistName, id]);

  const displayArtist = artist ?? {
    id: routeArtistId ?? 0,
    name: artistName || "Artist",
    picture: null,
    popularity: 0,
    url: "",
  };
  const hasArtistIdentity = Boolean(artist || displayArtist.name !== "Artist");
  const canFavoriteArtist = typeof displayArtist.id === "number" && displayArtist.id > 0;

  const openArtistSectionPage = (section: string) => {
    if (!hasArtistIdentity) return;
    const params = new URLSearchParams({ name: displayArtist.name });
    const sectionArtistId = id || displayArtist.id;
    navigate(`/artist/${sectionArtistId}/section/${section}?${params.toString()}`);
  };

  function renderArtistSectionRow<T>(
    items: T[],
    section: string,
    renderItem: (item: T, index: number) => ReactNode,
    options?: {
      scrollMode?: "auto" | "always";
    },
  ) {
    return (
      <CarouselSection
        items={items}
        sectionKey={section}
        carousel={carousel}
        className="artist-page-grid"
        scrollMode={useDesktopArtistShelfPaging ? "auto" : options?.scrollMode ?? "always"}
        renderItem={renderItem}
      />
    );
  }

  const artistImageUrl = useResolvedArtistImage(
    artist?.id ?? routeArtistId ?? undefined,
    artist?.picture ? getTidalImageUrl(artist.picture, "750x750") : null,
    displayArtist.name,
  );
  const artistDescription = hasArtistIdentity
    ? sanitizeArtistBio(bio) ||
      sanitizeArtistBio(artist?.bio || "") ||
      `Discover popular tracks, albums and related artists from ${displayArtist.name}.`
    : "";

  usePageMetadata(hasArtistIdentity ? {
    title: displayArtist.name,
    description: artistDescription,
    image: artistImageUrl !== "/placeholder.svg" ? artistImageUrl : undefined,
    imageAlt: `${displayArtist.name} artist image`,
    type: "profile",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "MusicGroup",
      name: displayArtist.name,
      description: artistDescription,
      image: artistImageUrl !== "/placeholder.svg" ? artistImageUrl : undefined,
      url:
        typeof window !== "undefined"
          ? new URL(window.location.pathname, window.location.origin).toString()
          : undefined,
    },
  } : null);

  const hasVisibleArtistContent =
    topTracks.length > 0 ||
    albums.length > 0 ||
    singlesAndEps.length > 0 ||
    artistGridArchives.length > 0 ||
    relatedArtists.length > 0;



  if (!artist && !loading && !hasVisibleArtistContent) {
    return <div className="p-8 text-foreground">Artist not found.</div>;
  }

  const isCurrentArtist = currentTrack && topTracks.some((t) => t.id === currentTrack.id);
  const hasArtistMix = Boolean(artist?.mixes?.ARTIST_MIX);
  const favorite = canFavoriteArtist ? isFavorite(displayArtist.id) : false;

  const handleToggleFavorite = async () => {
    if (!canFavoriteArtist) return;
    if (!user) {
      const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      navigate("/auth", { state: { from } });
      return;
    }

    const success = await toggleFavorite({
      artistId: displayArtist.id,
      artistName: displayArtist.name,
      artistImageUrl,
    });

    if (!success) {
      toast.error("Failed to update favorite artist");
      return;
    }
    toast.success(favorite ? `Removed ${displayArtist.name} from favorites` : `Added ${displayArtist.name} to favorites`);
  };

  const handleToggleSavedAlbum = async (album: TidalAlbum) => {
    if (!user) {
      const from = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      navigate("/auth", { state: { from } });
      return;
    }

    const albumArtist = album.artists?.[0]?.name || album.artist?.name || displayArtist.name;
    const albumCoverUrl = getTidalImageUrl(album.cover, "320x320");
    const albumYear = album.releaseDate ? new Date(album.releaseDate).getFullYear() : null;
    const wasSaved = isAlbumSaved(album.id);

    const success = await toggleSavedAlbum({
      albumId: album.id,
      albumTitle: album.title,
      albumArtist,
      albumCoverUrl,
      albumYear,
    });

    if (!success) {
      toast.error("Failed to update saved album");
      return;
    }

    toast.success(wasSaved ? `Removed ${album.title} from saved albums` : `Saved ${album.title}`);
  };

  const cleanBio = sanitizeArtistBio(bio);
  const rawHeroBio = bio || artist?.bio || "";
  const fallbackDescription = "";
  const heroBio = cleanBio || sanitizeArtistBio(artist?.bio || "") || fallbackDescription;
  const hasDedicatedBiography = rawHeroBio.trim().length > 0;

  const handleBioLinkClick = (type: BioLinkType, targetId: string, label: string) => {
    setBioDialogOpen(false);
 
    if (type === "artist") {
      navigate(`/artist/${targetId}?name=${encodeURIComponent(label)}`);
      return;
    }
 
    if (type === "album") {
      const params = new URLSearchParams();
      if (label) params.set("title", label);
      const query = params.toString();
      const path = `/album/tidal-${targetId}${query ? `?${query}` : ""}`;
      navigate(path, {
        state: {
          albumInfo: {
            title: label,
            artist: displayArtist.name,
          },
        },
      });
      return;
    }
 
    if (type === "playlist") {
      navigate(`/playlist/${targetId}`);
      return;
    }
 
    navigate(`/search?q=${encodeURIComponent(label || targetId)}`);
  };
 
  const biographyContent = hasDedicatedBiography
    ? renderArtistBioContent(rawHeroBio, handleBioLinkClick)
    : [];
 
  const heroBody = heroBio.trim() ? (
    <div className="max-w-3xl">
      <p
        className="overflow-hidden text-sm leading-7 text-white/84 md:text-[15px] md:leading-8"
        style={{
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: 3,
        }}
      >
        {heroBio}
      </p>
      {hasDedicatedBiography ? (
        <button
          type="button"
          className="mt-1 block text-sm font-bold leading-7 text-white/90 transition-colors hover:text-white md:text-[15px] md:leading-8"
          onClick={() => setBioDialogOpen(true)}
        >
          Read more
        </button>
      ) : null}
    </div>
  ) : undefined;
 
  const heroMeta = (
    <>
      {albums.length > 0 ? (
        <span className="detail-chip">
          <span>Albums</span>
          <strong>{albums.length}</strong>
        </span>
      ) : null}
      {singlesAndEps.length > 0 ? (
        <span className="detail-chip">
          <span>Singles</span>
          <strong>{singlesAndEps.length}</strong>
        </span>
      ) : null}
      {artistGridArchives.length > 0 ? (
        <span className="detail-chip">
          <span>Unreleased</span>
          <strong>{artistGridArchives.length}</strong>
        </span>
      ) : null}
    </>
  );

  const handleShareArtist = async () => {
    const url = window.location.href;
    await copyPlainTextToClipboard(url);
    toast.success("Artist link copied to clipboard");
  };

  const handleShuffleArtist = () => {
    if (topTracks.length === 0) return;
    const shuffledTracks = [...topTracks].sort(() => Math.random() - 0.5);
    play(shuffledTracks[0], shuffledTracks);
  };

  return (
    <PageTransition>
      <div ref={containerRef} className="artist-page-shell page-shell home-page-surface bg-black hover-desaturate-page">
        <DetailHero
          artworkUrl={artistImageUrl}
          artworkWrapper={(artwork) => (
            <ArtistContextMenu
              artistId={displayArtist.id}
              artistName={displayArtist.name}
              artistImageUrl={artistImageUrl}
            >
              {artwork}
            </ArtistContextMenu>
          )}
          body={showSkeleton ? (
            <div className="flex flex-col gap-2 max-w-lg mt-2">
               <div className="w-[85%] h-3.5 rounded bg-white/[0.05] animate-pulse" />
               <div className="w-[60%] h-3.5 rounded bg-white/[0.04] animate-pulse" />
            </div>
          ) : heroBody}
          dragPayload={topTracks.length > 0 ? {
            label: displayArtist.name,
            source: "selection",
            tracks: topTracks,
          } : undefined}
          label="Artist"
          meta={showSkeleton ? (
            <div className="flex gap-2.5 mt-3">
              <div className="w-16 h-5 rounded bg-white/[0.05] animate-pulse" />
              <div className="w-16 h-5 rounded bg-white/[0.05] animate-pulse" />
              <div className="w-16 h-5 rounded bg-white/[0.05] animate-pulse" />
            </div>
          ) : heroMeta}
          title={displayArtist.name}
          videoTrackId={artistVideos[0]?.id}
        />

        <DetailActionBar columns={5}>
        <Button
          variant="secondary"
          className={DETAIL_PRIMARY_ACTION_BUTTON_CLASS}
          disabled={showSkeleton || topTracks.length === 0}
          onClick={() => {
            if (isCurrentArtist) togglePlay();
            else if (topTracks.length) play(topTracks[0], topTracks);
          }}
        >
          {isCurrentArtist && isPlaying ? (
            <Pause className="hero-action-icon w-4 h-4 mr-2 fill-current" />
          ) : (
            <Play className="hero-action-icon w-4 h-4 mr-2 fill-current" />
          )}
          <span className="hero-action-label relative z-10">Play</span>
        </Button>
        <Button
          variant="secondary"
          className={DETAIL_ACTION_BUTTON_CLASS}
          onClick={handleShuffleArtist}
          disabled={showSkeleton || topTracks.length === 0}
        >
          <Shuffle className="hero-action-icon w-4 h-4 mr-2" />
          <span className="hero-action-label relative z-10">Shuffle</span>
        </Button>
        <Button
          variant="secondary"
          className={DETAIL_ACTION_BUTTON_CLASS}
          onClick={() => navigate(buildArtistMixPath(displayArtist.id, displayArtist.name))}
          disabled={showSkeleton}
        >
          <Music className="hero-action-icon w-4 h-4 mr-2" />
          <span className="hero-action-label relative z-10">{hasArtistMix ? "Mix" : "Radio"}</span>
        </Button>
        <Button
          variant="secondary"
          className={DETAIL_ACTION_BUTTON_CLASS}
          onClick={handleToggleFavorite}
          disabled={showSkeleton || !canFavoriteArtist}
        >
          <Heart
            className={`hero-action-icon w-4 h-4 mr-2 transition-colors ${favorite
              ? "fill-current text-[hsl(var(--player-waveform))] group-hover:text-[hsl(var(--dynamic-accent-foreground))]"
              : ""
              }`}
          />
          <span className="hero-action-label relative z-10">{favorite ? "Favorited" : "Add"}</span>
        </Button>
        <Button
          variant="secondary"
          className={DETAIL_ACTION_BUTTON_CLASS}
          onClick={handleShareArtist}
          disabled={showSkeleton}
        >
          <Share className="hero-action-icon w-4 h-4 mr-2" />
          <span className="hero-action-label relative z-10">Share</span>
        </Button>
        </DetailActionBar>

      {showSkeleton ? (
        <>
          {/* Skeleton Popular Tracks */}
          <section className="px-8 pt-4 pb-2">
            <div className="w-32 h-5 rounded bg-white/[0.07] animate-pulse mb-4" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-2.5">
                <div className="w-5 h-4 rounded bg-white/[0.04] animate-pulse" />
                <div className="w-10 h-10 rounded bg-white/[0.06] animate-pulse shrink-0" />
                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <div className="h-3.5 rounded bg-white/[0.07] animate-pulse" style={{ width: `${55 + i * 8}%`, maxWidth: "280px" }} />
                  <div className="h-3 rounded bg-white/[0.04] animate-pulse" style={{ width: `${30 + i * 5}%`, maxWidth: "160px" }} />
                </div>
                <div className="w-10 h-3 rounded bg-white/[0.04] animate-pulse shrink-0" />
              </div>
            ))}
          </section>

          {/* Skeleton Album Shelf */}
          <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden px-8 pt-6", PANEL_SURFACE_CLASS)}>
            <div className="w-28 h-5 rounded bg-white/[0.07] animate-pulse mb-4" />
            <div className="flex gap-4 overflow-hidden">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="shrink-0" style={{ width: "180px" }}>
                  <div className="w-full aspect-square rounded-lg bg-white/[0.06] animate-pulse" />
                  <div className="mt-2.5 w-[75%] h-3.5 rounded bg-white/[0.06] animate-pulse" />
                  <div className="mt-1.5 w-[50%] h-3 rounded bg-white/[0.04] animate-pulse" />
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {tracksLoading && topTracks.length === 0 ? (
            <section className="px-8 pt-4 pb-2">
              <div className="w-32 h-5 rounded bg-white/[0.07] animate-pulse mb-4" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 py-2.5">
                  <div className="w-5 h-4 rounded bg-white/[0.04] animate-pulse" />
                  <div className="w-10 h-10 rounded bg-white/[0.06] animate-pulse shrink-0" />
                  <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                    <div className="h-3.5 rounded bg-white/[0.07] animate-pulse" style={{ width: `${55 + i * 8}%`, maxWidth: "260px" }} />
                    <div className="h-3 rounded bg-white/[0.04] animate-pulse" style={{ width: `${30 + i * 5}%`, maxWidth: "160px" }} />
                  </div>
                  <div className="w-10 h-3 rounded bg-white/[0.04] animate-pulse shrink-0" />
                </div>
              ))}
            </section>
          ) : (
            <ArtistTrackSection
              title="Popular"
              tracks={topTracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              play={play}
              isLiked={isLiked}
              toggleLike={toggleLike}
              initialVisibleCount={initialVisibleCount}
              showAll={showAllTracks}
              onToggleShowAll={() => setShowAllTracks((prev) => !prev)}
            />
          )}

          {albumsLoading && albums.length === 0 ? (
            <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden px-8 pt-6", PANEL_SURFACE_CLASS)}>
              <div className="w-28 h-5 rounded bg-white/[0.07] animate-pulse mb-4" />
              <div className="flex gap-4 overflow-hidden">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="shrink-0" style={{ width: "180px" }}>
                    <div className="w-full aspect-square rounded-lg bg-white/[0.06] animate-pulse" />
                    <div className="mt-2.5 w-[75%] h-3.5 rounded bg-white/[0.06] animate-pulse" />
                    <div className="mt-1.5 w-[50%] h-3 rounded bg-white/[0.04] animate-pulse" />
                  </div>
                ))}
              </div>
            </section>
          ) : albums.length > 0 ? (
            <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden", PANEL_SURFACE_CLASS)}>
              {(() => {
                const sectionKey = "albums";
                const currentPage = carousel.getCurrentPage("albums", albums.length);
                return (
                  <>
              <ArtistSectionHeader
                title="Albums"
                showPager={carousel.shouldShowPager(sectionKey, albums.length)}
                onPageBack={() => carousel.moveSectionPage(sectionKey, albums.length, -1)}
                onPageForward={() => carousel.moveSectionPage(sectionKey, albums.length, 1)}
                canPageBack={carousel.getCurrentPage(sectionKey, albums.length) > 0}
                canPageForward={carousel.getCurrentPage(sectionKey, albums.length) < carousel.getPageCount(albums.length) - 1}
                onViewAll={carousel.canViewAll(albums.length) ? () => openArtistSectionPage(sectionKey) : undefined}
              />
              {renderArtistSectionRow(albums, sectionKey, (album, index) => (
                <HomeAlbumCard
                  key={album.id}
                  album={mapArtistAlbumToHomeAlbum(album)}
                  saved={isAlbumSaved(album.id)}
                  onToggleSave={() => void handleToggleSavedAlbum(album)}
                  isPriority={isVisibleShelfItemPriority(currentPage, carousel.cardCount, index)}
                  lightweight={denseArtistShelf}
                />
              ))}
                  </>
                );
              })()}
            </section>
          ) : null}

          {singlesAndEps.length > 0 && (
            <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden", PANEL_SURFACE_CLASS)}>
              {(() => {
                const sectionKey = "singles-and-eps";
                const currentPage = carousel.getCurrentPage(sectionKey, singlesAndEps.length);
                return (
                  <>
              <ArtistSectionHeader
                title="Singles & EPs"
                showPager={carousel.shouldShowPager(sectionKey, singlesAndEps.length)}
                onPageBack={() => carousel.moveSectionPage(sectionKey, singlesAndEps.length, -1)}
                onPageForward={() => carousel.moveSectionPage(sectionKey, singlesAndEps.length, 1)}
                canPageBack={carousel.getCurrentPage(sectionKey, singlesAndEps.length) > 0}
                canPageForward={carousel.getCurrentPage(sectionKey, singlesAndEps.length) < carousel.getPageCount(singlesAndEps.length) - 1}
                onViewAll={carousel.canViewAll(singlesAndEps.length) ? () => openArtistSectionPage(sectionKey) : undefined}
              />
              {renderArtistSectionRow(singlesAndEps, sectionKey, (album, index) => (
                <HomeAlbumCard
                  key={album.id}
                  album={mapArtistAlbumToHomeAlbum(album)}
                  saved={isAlbumSaved(album.id)}
                  onToggleSave={() => void handleToggleSavedAlbum(album)}
                  isPriority={isVisibleShelfItemPriority(currentPage, carousel.cardCount, index)}
                  lightweight={denseArtistShelf}
                />
              ))}
                  </>
                );
              })()}
            </section>
          )}

          {artistGridArchives.length > 0 && (
            <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden", PANEL_SURFACE_CLASS)}>
              {(() => {
                const sectionKey = "artistgrid-archives";
                const currentPage = carousel.getCurrentPage(sectionKey, artistGridArchives.length);
                return (
                  <>
              <ArtistSectionHeader
                title="Unreleased Music"
                showPager={carousel.shouldShowPager(sectionKey, artistGridArchives.length)}
                onPageBack={() => carousel.moveSectionPage(sectionKey, artistGridArchives.length, -1)}
                onPageForward={() => carousel.moveSectionPage(sectionKey, artistGridArchives.length, 1)}
                canPageBack={carousel.getCurrentPage(sectionKey, artistGridArchives.length) > 0}
                canPageForward={carousel.getCurrentPage(sectionKey, artistGridArchives.length) < carousel.getPageCount(artistGridArchives.length) - 1}
                onViewAll={carousel.canViewAll(artistGridArchives.length) ? () => openArtistSectionPage(sectionKey) : undefined}
              />
              {renderArtistSectionRow(artistGridArchives, sectionKey, (archive, index) => (
                <ArtistGridArtistCard
                  key={`${archive.name}-${archive.url}`}
                  artist={archive}
                  isPriority={isVisibleShelfItemPriority(currentPage, carousel.cardCount, index)}
                  onOpenPrimary={() => {
                    if (!archive.sheetId) {
                      window.open(archive.url, "_blank", "noopener,noreferrer");
                      return;
                    }

                    navigate(`/browse/artistgrid/${archive.sheetId}?artist=${encodeURIComponent(archive.cleanName)}`);
                  }}
                  onOpenSheet={() => window.open(getArtistGridSheetEditUrl(archive.url), "_blank", "noopener,noreferrer")}
                />
              ))}
                  </>
                );
              })()}
            </section>
          )}

          {relatedArtists.length > 0 && (
            <section className={cn("artist-page-section home-motion-section page-panel overflow-hidden", PANEL_SURFACE_CLASS)}>
              {(() => {
                const sectionKey = "related-artists";
                const currentPage = carousel.getCurrentPage(sectionKey, relatedArtists.length);
                return (
                  <>
              <ArtistSectionHeader
                title="Related Artists"
                showPager={carousel.shouldShowPager(sectionKey, relatedArtists.length)}
                onPageBack={() => carousel.moveSectionPage(sectionKey, relatedArtists.length, -1)}
                onPageForward={() => carousel.moveSectionPage(sectionKey, relatedArtists.length, 1)}
                canPageBack={carousel.getCurrentPage(sectionKey, relatedArtists.length) > 0}
                canPageForward={carousel.getCurrentPage(sectionKey, relatedArtists.length) < carousel.getPageCount(relatedArtists.length) - 1}
                onViewAll={carousel.canViewAll(relatedArtists.length) ? () => openArtistSectionPage(sectionKey) : undefined}
              />
              {renderArtistSectionRow(relatedArtists, sectionKey, (relatedArtist, index) => (
                <ArtistCard
                  key={relatedArtist.id}
                  id={relatedArtist.id}
                  name={relatedArtist.name}
                  imageUrl={relatedArtist.picture}
                  isPriority={isVisibleShelfItemPriority(currentPage, carousel.cardCount, index)}
                  lightweight={denseArtistShelf}
                />
              ))}
                  </>
                );
              })()}
            </section>
          )}
        </>
      )}

      <Dialog open={bioDialogOpen} onOpenChange={setBioDialogOpen}>
        <DialogContent className="artist-biography-dialog flex w-[min(1120px,calc(100vw-32px))] max-w-[1120px] flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-white/10 px-8 py-6 pr-20">
            <DialogTitle className="text-2xl font-bold tracking-tight">Artist Biography</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 max-h-[min(72vh,calc(100vh-10rem))] overflow-y-auto px-8 py-8">
            <div className="space-y-6 text-[1.05rem] leading-[1.95] text-white/92">
              {biographyContent}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      </div>
    </PageTransition>
  );
}
