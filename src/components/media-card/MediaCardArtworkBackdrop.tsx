import { cn } from "@/lib/utils/utils";
import { useMotionPreferences } from "@/hooks/ui/useMotionPreferences";

type MediaCardArtworkBackdropProps = {
  artworkUrl: string;
  className?: string;
  imageClassName?: string;
  isPriority?: boolean;
  overlayClassName?: string;
};

const DEFAULT_OVERLAY_CLASS =
  "absolute inset-0 bg-gradient-to-b from-white/6 via-black/8 to-black/26";

export function MediaCardArtworkBackdrop({
  artworkUrl,
  className,
  imageClassName,
  isPriority = false,
  overlayClassName = DEFAULT_OVERLAY_CLASS,
}: MediaCardArtworkBackdropProps) {
  const { lowEndDevice } = useMotionPreferences();
  const shouldRenderArtworkWash =
    Boolean(artworkUrl) &&
    !lowEndDevice;

  return (
    <div className={cn("media-card-artwork-backdrop pointer-events-none absolute inset-0 z-0 overflow-hidden", className)} aria-hidden="true">
      {shouldRenderArtworkWash ? (
        <div className="shell-artwork-wash">
          <img
            src={artworkUrl}
            alt=""
            loading={isPriority ? "eager" : "lazy"}
            fetchPriority={isPriority ? "low" : "auto"}
            decoding="async"
            className={imageClassName}
          />
        </div>
      ) : null}
      <div className={overlayClassName} />
    </div>
  );
}
