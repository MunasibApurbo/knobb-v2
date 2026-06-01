import { motion } from "framer-motion";
import { ArrowUpRight, FileSpreadsheet } from "@/lib/icons/lucide-wrapper";

import {
  MediaCardArtworkBackdrop,
  MediaCardShell,
  MEDIA_CARD_ACTION_ICON_CLASS,
  MEDIA_CARD_ARTWORK_CLASS,
  MEDIA_CARD_BODY_CLASS,
  MEDIA_CARD_FAVORITE_BUTTON_CLASS,
  MEDIA_CARD_META_CLASS,
  MEDIA_CARD_PLAY_BUTTON_CLASS,
  MEDIA_CARD_TITLE_CLASS,
} from "@/components/media-card";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";
import { getControlHover, getControlTap, getMotionProfile } from "@/lib/ui/motion";
import { cn } from "@/lib/utils/utils";
import type { ArtistGridArtist } from "@/lib/api/unreleasedArchiveApi";

type ArtistGridArtistCardProps = {
  artist: ArtistGridArtist;
  isPriority?: boolean;
  onOpenPrimary: () => void;
  onOpenSheet?: () => void;
};

export function ArtistGridArtistCard({
  artist,
  isPriority,
  onOpenPrimary,
  onOpenSheet,
}: ArtistGridArtistCardProps) {
  const { motionEnabled, websiteMode } = useMotionPreferences();
  const motionProfile = getMotionProfile(websiteMode);
  const trackerLabel = artist.credit || "ArtistGrid archive";
  const trackerMeta = artist.isAlt ? "Alternate" : "Primary";

  const safeImageUrl = artist.imageUrl && artist.imageUrl.startsWith("http")
    ? `/api/image-proxy?url=${encodeURIComponent(artist.imageUrl)}`
    : artist.imageUrl || "/placeholder.svg";

  return (
    <MediaCardShell onClick={onOpenPrimary}>
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        <img
          src={safeImageUrl}
          alt={artist.cleanName}
          loading={isPriority ? "eager" : "lazy"}
          fetchPriority={isPriority ? "high" : "auto"}
          decoding="async"
          draggable={false}
          width="512"
          height="512"
          sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 20vw"
          className={MEDIA_CARD_ARTWORK_CLASS}
          onError={(event) => {
            (event.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />

        <motion.button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onOpenPrimary();
          }}
          className={MEDIA_CARD_PLAY_BUTTON_CLASS}
          aria-label={`Open ${artist.cleanName} archive`}
          whileHover={getControlHover(motionEnabled, websiteMode)}
          whileTap={getControlTap(motionEnabled, websiteMode)}
          transition={motionProfile.spring.control}
        >
          <ArrowUpRight className={MEDIA_CARD_ACTION_ICON_CLASS} />
        </motion.button>

        {onOpenSheet ? (
          <motion.button
            type="button"
            aria-label={`Open ${artist.cleanName} sheet`}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenSheet();
            }}
            className={MEDIA_CARD_FAVORITE_BUTTON_CLASS}
            whileHover={getControlHover(motionEnabled, websiteMode)}
            whileTap={getControlTap(motionEnabled, websiteMode)}
            transition={motionProfile.spring.control}
          >
            <FileSpreadsheet className={MEDIA_CARD_ACTION_ICON_CLASS} />
          </motion.button>
        ) : null}
      </div>

      <div className={cn(MEDIA_CARD_BODY_CLASS, "relative")}>
        <MediaCardArtworkBackdrop artworkUrl={artist.imageUrl} isPriority={isPriority} />
        <p className={cn(MEDIA_CARD_TITLE_CLASS, "truncate font-medium")}>
          {artist.cleanName}
        </p>
        <p className={cn(MEDIA_CARD_META_CLASS, "truncate flex items-center gap-1.5")}>
          <span className="truncate">{trackerLabel}</span>
          <span className="text-white/20 shrink-0">•</span>
          <span className="text-white/40 shrink-0">{trackerMeta}</span>
        </p>
      </div>
    </MediaCardShell>
  );
}
