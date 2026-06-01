import { ChevronLeft, RefreshCw } from "@/lib/icons/lucide-wrapper";
import { motion } from "framer-motion";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";

import { PageTransition } from "@/components/layout/PageTransition";
import { useHomeFeeds } from "@/hooks/data/useHomeFeeds";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { usePlayHistory } from "@/hooks/library/usePlayHistory";
import { useAuth } from "@/contexts/AuthContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { ArtistCardWrapper, HomeAlbumCard, TrackCard } from "@/components/home/HomeMediaCards";
import { HOME_SECTION_CONFIG, isHomeSectionKey } from "@/lib/navigation/homeSections";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import { useResponsiveMediaCardCount } from "@/hooks/ui/useResponsiveMediaCardCount";
import { useSettings } from "@/contexts/SettingsContext";

const stagger = {
  hidden: { opacity: 1 },
  show: { opacity: 1, transition: { staggerChildren: 0, delayChildren: 0 } },
};

export default function HomeSectionPage() {
  const navigate = useNavigate();
  const { section } = useParams<{ section: string }>();
  const { user } = useAuth();
  const { getHistory } = usePlayHistory();
  const { favoriteArtists } = useFavoriteArtists();
  const { isLiked, toggleLike } = useLikedSongs();
  const { isSaved: isAlbumSaved, toggleSavedAlbum } = useSavedAlbums();
  const { cardSize } = useSettings();
  const { containerRef, collapsedCount } = useResponsiveMediaCardCount(cardSize);
  const {
    error,
    loaded,
    newReleases,
    recommendedAlbums,
    recommendedArtists,
    recommendedTracks,
    recentTracks,
    reloadingSection,
    reloadSection,
    retryInitialLoad,
  } = useHomeFeeds({
    favoriteArtists,
    getHistory,
    userId: user?.id,
  });

  if (!section || !isHomeSectionKey(section)) {
    return <Navigate to={APP_HOME_PATH} replace />;
  }

  const config = HOME_SECTION_CONFIG[section];
  const items =
    section === "recommended"
      ? recommendedTracks
      : section === "newreleases"
        ? newReleases
        : section === "recent"
          ? recentTracks
          : section === "recalbums"
            ? recommendedAlbums
            : recommendedArtists;

  if (loaded && error && items.length === 0) {
    return (
      <PageTransition>
        <div className="hover-desaturate-page space-y-8 px-4 py-8 md:px-6">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              See Less
            </button>
          </div>
          <div className="flex min-h-[18rem] flex-col items-center justify-center gap-4 text-center">
            <p className="text-lg font-semibold text-foreground">Failed to load {config.title.toLowerCase()}</p>
            <button
              type="button"
              onClick={() => {
                void retryInitialLoad();
              }}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>
          </div>
        </div>
      </PageTransition>
    );
  }

  const gridStyle = {
    display: "grid",
    gap: "clamp(12px, calc(12px * var(--app-ui-scale)), 18px)",
    gridTemplateColumns: `repeat(var(--home-row-columns, ${collapsedCount}), minmax(0, 1fr))`,
    "--home-row-columns": Math.max(1, collapsedCount),
  } as React.CSSProperties;

  return (
    <PageTransition>
      <div ref={containerRef} className="hover-desaturate-page space-y-8 px-4 py-8 md:px-6">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              See Less
            </button>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-foreground md:text-5xl">{config.title}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{items.length} cards</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void reloadSection(section);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${reloadingSection === section ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {items.length > 0 ? (
          <motion.div variants={stagger} initial="hidden" animate="show" className="hover-desaturate-grid" style={gridStyle}>
            {config.itemType === "track" &&
              (items as typeof recommendedTracks).map((track, index, allTracks) => (
                <motion.div key={`${section}-${track.id}-${index}`} variants={stagger} style={{ minWidth: 0 }}>
                  <TrackCard
                    track={track}
                    tracks={allTracks}
                    liked={isLiked(track.id)}
                    onToggleLike={() => {
                      void toggleLike(track);
                    }}
                  />
                </motion.div>
              ))}

            {config.itemType === "album" &&
              (items as typeof recommendedAlbums).map((album) => (
                <motion.div key={`${section}-${album.id}`} variants={stagger} style={{ minWidth: 0 }}>
                  <HomeAlbumCard
                    album={album}
                    saved={isAlbumSaved(album.id)}
                    onToggleSave={() => {
                      void toggleSavedAlbum({
                        albumId: album.id,
                        albumTitle: album.title,
                        albumArtist: album.artist || "Various Artists",
                        albumCoverUrl: album.coverUrl,
                      });
                    }}
                  />
                </motion.div>
              ))}

            {config.itemType === "artist" &&
              (items as typeof recommendedArtists).map((artist) => (
                <motion.div key={`${section}-${artist.id}`} variants={stagger} style={{ minWidth: 0 }}>
                  <ArtistCardWrapper artist={artist} />
                </motion.div>
              ))}
          </motion.div>
        ) : loaded ? (
          <div className="border border-white/10 px-5 py-10 text-center text-muted-foreground">
            Nothing to show here right now. <Link to={APP_HOME_PATH} className="underline underline-offset-4">Go back home</Link>.
          </div>
        ) : null}
      </div>
    </PageTransition>
  );
}
