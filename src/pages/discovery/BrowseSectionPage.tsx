import { ChevronLeft } from "@/lib/icons/lucide-wrapper";
import { motion } from "framer-motion";
import { Navigate, useNavigate, useParams } from "react-router-dom";

import { ArtistCardWrapper, HomeAlbumCard, PlaylistCard, TrackCard } from "@/components/home/HomeMediaCards";
import { PageTransition } from "@/components/layout/PageTransition";
import { useAuth } from "@/contexts/AuthContext";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useBrowseHotNew } from "@/hooks/data/useBrowseHotNew";
import { useHomeFeeds } from "@/hooks/data/useHomeFeeds";
import { usePlayHistory } from "@/hooks/library/usePlayHistory";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { useResponsiveMediaCardCount } from "@/hooks/ui/useResponsiveMediaCardCount";
import { useSettings } from "@/contexts/SettingsContext";

const stagger = {
  hidden: { opacity: 1 },
  show: { opacity: 1, transition: { staggerChildren: 0, delayChildren: 0 } },
};

export default function BrowseSectionPage() {
  const { sectionId } = useParams<{ sectionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { favoriteArtists } = useFavoriteArtists();
  const { getHistory } = usePlayHistory();
  const { isLiked, toggleLike } = useLikedSongs();
  const { isSaved: isAlbumSaved, toggleSavedAlbum } = useSavedAlbums();
  const { cardSize } = useSettings();
  const { containerRef, collapsedCount } = useResponsiveMediaCardCount(cardSize);
  const {
    loaded: homeLoaded,
    newReleases,
    recommendedAlbums,
    recommendedArtists,
    recommendedTracks,
    recentTracks,
  } = useHomeFeeds({
    favoriteArtists,
    getHistory,
    userId: user?.id,
  });
  const {
    enhancedLoaded,
    loaded: browseLoaded,
    sections,
  } = useBrowseHotNew({
    baseLoaded: homeLoaded,
    newReleases,
    recommendedAlbums,
    recommendedArtists,
    recommendedTracks,
    recentTracks,
  });

  const section = sections.find((candidate) => candidate.id === sectionId && candidate.type !== "genres");

  if (browseLoaded && enhancedLoaded && !section) {
    return <Navigate to="/browse" replace />;
  }

  const renderCards = () => {
    if (!section || section.type === "genres") return null;

    if (section.type === "albums") {
      return section.items.map((album) => (
        <motion.div key={`album-${album.id}`} variants={stagger} style={{ minWidth: 0 }}>
          <HomeAlbumCard
            album={album}
            saved={isAlbumSaved(album.id)}
            onToggleSave={() => {
              void toggleSavedAlbum({
                albumId: album.id,
                albumTitle: album.title,
                albumArtist: album.artist || "Various Artists",
                albumCoverUrl: album.coverUrl,
                albumYear: album.releaseDate ? new Date(album.releaseDate).getFullYear() : null,
              });
            }}
          />
        </motion.div>
      ));
    }

    if (section.type === "artists") {
      return section.items.map((artist) => (
        <motion.div key={`artist-${artist.id}`} variants={stagger} style={{ minWidth: 0 }}>
          <ArtistCardWrapper artist={artist} />
        </motion.div>
      ));
    }

    if (section.type === "playlists") {
      return section.items.map((playlist) => (
        <motion.div key={`playlist-${playlist.id}`} variants={stagger} style={{ minWidth: 0 }}>
          <PlaylistCard
            playlistId={playlist.id}
            title={playlist.title}
            coverUrl={playlist.coverUrl}
            trackCount={playlist.trackCount}
            kind={playlist.source === "qobuz" ? "qobuz" : "tidal"}
          />
        </motion.div>
      ));
    }

    return section.items.map((track) => (
      <motion.div key={`track-${track.id}`} variants={stagger} style={{ minWidth: 0 }}>
        <TrackCard
          track={track}
          tracks={section.items}
          liked={isLiked(track.id)}
          onToggleLike={() => {
            void toggleLike(track);
          }}
        />
      </motion.div>
    ));
  };

  const cards = renderCards();

  const gridStyle = {
    display: "grid",
    gap: "clamp(12px, calc(12px * var(--app-ui-scale)), 18px)",
    gridTemplateColumns: `repeat(var(--home-row-columns, ${collapsedCount}), minmax(0, 1fr))`,
    "--home-row-columns": Math.max(1, collapsedCount),
  } as React.CSSProperties;

  return (
    <PageTransition>
      <div ref={containerRef} className="hover-desaturate-page space-y-8 px-4 py-8 md:px-6">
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
            <h1 className="text-3xl font-black tracking-tight text-foreground md:text-5xl">{section?.title || "Browse"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {section ? `${section.items.length} cards` : "Loading cards"}
            </p>
          </div>
        </div>

        {cards ? (
          <motion.div variants={stagger} initial="hidden" animate="show" className="hover-desaturate-grid" style={gridStyle}>
            {cards}
          </motion.div>
        ) : null}
      </div>
    </PageTransition>
  );
}
