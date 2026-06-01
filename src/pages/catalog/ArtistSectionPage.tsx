import { ChevronLeft } from "@/lib/icons/lucide-wrapper";
import { motion } from "framer-motion";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ArtistCard } from "@/components/artist/ArtistCard";
import { ArtistGridArtistCard } from "@/components/artist-grid/ArtistGridArtistCard";
import { PageTransition } from "@/components/layout/PageTransition";
import { HomeAlbumCard } from "@/components/home/HomeMediaCards";
import { useArtistPageData } from "@/hooks/data/useArtistPageData";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { getTidalImageUrl } from "@/lib/api/musicApiTransforms";
import { getArtistGridSheetEditUrl } from "@/lib/api/unreleasedArchiveApi";
import type { TidalAlbum } from "@/lib/api/musicApiTypes";
import type { HomeAlbum } from "@/hooks/data/useHomeFeeds";
import { useResponsiveMediaCardCount } from "@/hooks/ui/useResponsiveMediaCardCount";
import { useSettings } from "@/contexts/SettingsContext";

const stagger = {
  hidden: { opacity: 1 },
  show: { opacity: 1, transition: { staggerChildren: 0, delayChildren: 0 } },
};

const ARTIST_SECTION_TITLES = {
  albums: "Albums",
  "singles-and-eps": "Singles & EPs",
  "artistgrid-archives": "Unreleased Music",
  "related-artists": "Related Artists",
} as const;

type ArtistSectionKey = keyof typeof ARTIST_SECTION_TITLES;

function isArtistSectionKey(value: string | undefined): value is ArtistSectionKey {
  return Boolean(value && value in ARTIST_SECTION_TITLES);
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

export default function ArtistSectionPage() {
  const { id, section } = useParams<{ id: string; section: string }>();
  const [searchParams] = useSearchParams();
  const artistName = searchParams.get("name") || "";
  const navigate = useNavigate();
  const { isSaved: isAlbumSaved, toggleSavedAlbum } = useSavedAlbums();
  const { cardSize } = useSettings();
  const { containerRef, collapsedCount } = useResponsiveMediaCardCount(cardSize);
  const {
    albums,
    artist,
    artistGridArchives = [],
    loading,
    relatedArtists,
    singlesAndEps,
  } = useArtistPageData({ artistName, id, includeRadio: false });

  if (!isArtistSectionKey(section)) {
    return <Navigate to={id ? `/artist/${id}` : "/search"} replace />;
  }

  const title = ARTIST_SECTION_TITLES[section];
  const artistDisplayName = artist?.name || artistName || "Artist";

  const renderContent = () => {
    if (section === "albums") {
      return albums.map((album) => (
        <motion.div key={`album-${album.id}`} variants={stagger} style={{ minWidth: 0 }}>
          <HomeAlbumCard
            album={mapArtistAlbumToHomeAlbum(album)}
            saved={isAlbumSaved(album.id)}
            onToggleSave={() => {
              void toggleSavedAlbum({
                albumId: album.id,
                albumTitle: album.title,
                albumArtist: album.artist?.name || album.artists?.[0]?.name || "Various Artists",
                albumCoverUrl: album.cover ? getTidalImageUrl(album.cover, "750x750") : "/placeholder.svg",
                albumYear: album.releaseDate ? new Date(album.releaseDate).getFullYear() : null,
              });
            }}
          />
        </motion.div>
      ));
    }

    if (section === "singles-and-eps") {
      return singlesAndEps.map((album) => (
        <motion.div key={`single-${album.id}`} variants={stagger} style={{ minWidth: 0 }}>
          <HomeAlbumCard
            album={mapArtistAlbumToHomeAlbum(album)}
            saved={isAlbumSaved(album.id)}
            onToggleSave={() => {
              void toggleSavedAlbum({
                albumId: album.id,
                albumTitle: album.title,
                albumArtist: album.artist?.name || album.artists?.[0]?.name || "Various Artists",
                albumCoverUrl: album.cover ? getTidalImageUrl(album.cover, "750x750") : "/placeholder.svg",
                albumYear: album.releaseDate ? new Date(album.releaseDate).getFullYear() : null,
              });
            }}
          />
        </motion.div>
      ));
    }

    if (section === "artistgrid-archives") {
      return artistGridArchives.map((archive) => (
        <motion.div key={`${archive.name}-${archive.url}`} variants={stagger} style={{ minWidth: 0 }}>
          <ArtistGridArtistCard
            artist={archive}
            onOpenPrimary={() => {
              if (!archive.sheetId) {
                window.open(archive.url, "_blank", "noopener,noreferrer");
                return;
              }

              navigate(`/browse/artistgrid/${archive.sheetId}?artist=${encodeURIComponent(archive.cleanName)}`);
            }}
            onOpenSheet={() => window.open(getArtistGridSheetEditUrl(archive.url), "_blank", "noopener,noreferrer")}
          />
        </motion.div>
      ));
    }

    return relatedArtists.map((relatedArtist) => (
      <motion.div key={`related-${relatedArtist.id}`} variants={stagger} style={{ minWidth: 0 }}>
        <ArtistCard
          id={relatedArtist.id}
          name={relatedArtist.name}
          imageUrl={relatedArtist.picture}
        />
      </motion.div>
    ));
  };

  const cards = renderContent();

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
            <h1 className="text-3xl font-black tracking-tight text-foreground md:text-5xl">{title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {loading && cards.length === 0 ? `Loading ${artistDisplayName} cards` : `${cards.length} cards`}
            </p>
          </div>
        </div>

        {cards.length > 0 ? (
          <motion.div variants={stagger} initial="hidden" animate="show" className="hover-desaturate-grid" style={gridStyle}>
            {cards}
          </motion.div>
        ) : !loading ? (
          <div className="border border-white/10 px-5 py-10 text-center text-muted-foreground">
            No {title.toLowerCase()} to show for {artistDisplayName} right now.
          </div>
        ) : null}
      </div>
    </PageTransition>
  );
}
