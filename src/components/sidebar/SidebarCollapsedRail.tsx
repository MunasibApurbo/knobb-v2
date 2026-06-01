import { Album, Compass, HardDrive, Heart, Library, List, Music, Search } from "@/lib/icons/lucide-wrapper";
import type { NavigateFunction } from "react-router-dom";
import { useLocation } from "react-router-dom";
import { AlbumContextMenu } from "@/components/context-menu/AlbumContextMenu";
import { ArtistContextMenu } from "@/components/context-menu/ArtistContextMenu";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { PlaylistContextMenu } from "@/components/context-menu/PlaylistContextMenu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarOverflowMenu } from "@/components/sidebar/SidebarOverflowMenu";
import type { SidebarLibraryItem } from "@/components/sidebar/sidebarTypes";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useSettings } from "@/contexts/SettingsContext";
import { usePlaylists } from "@/hooks/library/usePlaylists";
import { useResolvedArtistImage } from "@/hooks/media/useResolvedArtistImage";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import { cn } from "@/lib/utils/utils";
import { useOptionalPlayer } from "@/contexts/PlayerContext";
import { getTrackArtworkUrl } from "@/lib/track/trackArtwork";

type SidebarCollapsedRailProps = {
  expandPanel: () => void;
  navigate: NavigateFunction;
  items: SidebarLibraryItem[];
  onOpenSearch: () => void;
};

export function SidebarCollapsedRail({
  expandPanel,
  items,
  navigate,
  onOpenSearch,
}: SidebarCollapsedRailProps) {
  const location = useLocation();
  const { t } = useLanguage();
  const { likedSongs } = useLikedSongs();
  const { playlists: userPlaylists } = usePlaylists();
  const { sidebarStyle } = useSettings();
  const player = useOptionalPlayer();
  const currentTrack = player?.currentTrack;
  const artworkUrl = currentTrack ? getTrackArtworkUrl(currentTrack) : null;
  const showArtworkShell = sidebarStyle === "artwork";
  const navigateHome = () => {
    try {
      window.localStorage.setItem("last-route", APP_HOME_PATH);
    } catch {
      // Ignore storage failures.
    }
    navigate(APP_HOME_PATH);
  };
  const railIconClassName = "sidebar-rail-icon h-5 w-5 shrink-0";
  const getButtonClass = (active = false) =>
    cn(
      "sidebar-rail-button menu-sweep-hover relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/8 transition-all duration-200 hover:border-white/14 hover:bg-white/[0.06] hover:text-white supports-[backdrop-filter]:backdrop-blur-xl focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
      active
        ? "border-[hsl(var(--player-waveform)/0.6)] bg-[hsl(var(--player-waveform)/0.12)] text-[hsl(var(--player-waveform))] hover:text-[hsl(var(--player-waveform))] hover:border-[hsl(var(--player-waveform)/0.8)]"
        : "bg-white/[0.03] supports-[backdrop-filter]:bg-white/[0.01] text-white/70 hover:text-white"
    );

  return (
    <div className={`desktop-shell-sidebar sidebar-collapsed-rail sidebar-shell sidebar-shell-${sidebarStyle} shell-black-chrome relative isolate flex h-full w-full flex-col overflow-hidden chrome-bar transition-colors duration-1000`}>
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {showArtworkShell && artworkUrl ? (
          <div className="absolute inset-0">
            <div className="shell-artwork-wash sidebar-shell-artwork-wash">
              <img
                src={artworkUrl}
                alt=""
                loading="eager"
                decoding="async"
              />
            </div>
          </div>
        ) : null}
        <div
          className="absolute inset-0"
          style={{
            background: showArtworkShell
              ? `radial-gradient(circle at 16% 16%, hsl(var(--dynamic-accent) / 0.26), transparent 34%),
radial-gradient(circle at 86% 92%, hsl(var(--dynamic-accent) / 0.14), transparent 42%),
linear-gradient(180deg, hsl(0 0% 100% / 0.04), transparent 24%, hsl(0 0% 0% / 0.42) 56%, hsl(0 0% 0% / 0.9) 100%)`
              : "linear-gradient(180deg, hsl(0 0% 0%), hsl(0 0% 0%))",
            opacity: showArtworkShell ? 0.92 : 1,
          }}
        />
      </div>

      <ScrollArea className="sidebar-scroll-area w-full flex-1 relative z-10">
        <div className="flex flex-col items-center gap-2 px-2 pt-4 pb-4">
          <button
            type="button"
            onClick={navigateHome}
            className={getButtonClass(location.pathname === APP_HOME_PATH)}
            title={t("nav.home")}
            aria-label={t("nav.home")}
          >
            <BrandLogo
              markClassName="sidebar-rail-logo h-5 w-5"
            />
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenSearch();
              expandPanel();
            }}
            className={getButtonClass(location.pathname === "/search")}
            title={t("nav.search")}
            aria-label={t("nav.search")}
          >
            <Search className={railIconClassName} absoluteStrokeWidth />
          </button>
          <button
            type="button"
            className={getButtonClass(location.pathname === "/browse")}
            title={t("nav.browse")}
            aria-label={t("nav.browse")}
            onClick={() => {
              navigate("/browse");
              expandPanel();
            }}
          >
            <Compass className={railIconClassName} absoluteStrokeWidth />
          </button>
          <SidebarOverflowMenu
            align="start"
            buttonClassName={getButtonClass(false)}
          />
          <button
            type="button"
            onClick={expandPanel}
            className={getButtonClass(false)}
            title={t("sidebar.yourLibrary")}
            aria-label={t("sidebar.yourLibrary")}
          >
            <List className={railIconClassName} absoluteStrokeWidth />
          </button>

          <div className="h-px w-8 bg-white/10 my-1 shrink-0" />

          {items.map((item, index) => (
            <CollapsedLibraryTile
              key={item.id}
              item={item}
              likedSongs={likedSongs}
              prioritizeImageLoading={index < 6}
              userPlaylists={userPlaylists}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function CollapsedLibraryTile({
  item,
  likedSongs,
  prioritizeImageLoading = false,
  userPlaylists,
}: {
  item: SidebarLibraryItem;
  likedSongs: import("@/types/music").Track[];
  prioritizeImageLoading?: boolean;
  userPlaylists: import("@/hooks/library/usePlaylists").UserPlaylist[];
}) {
  const resolvedArtistImage = useResolvedArtistImage(item.artistId, item.imageUrl, item.artistId ? item.title : undefined);
  const imageUrl = item.artistId ? resolvedArtistImage : item.imageUrl;
  const isArtist = item.type === "artist";
  const isLiked = item.type === "liked";
  const isAlbum = item.type === "album";
  const tile = (
    <button
      type="button"
      onClick={item.onClick}
      title={item.title}
      className={cn(
        "sidebar-collapsed-tile content-visibility-tile website-card-hover group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-all duration-200 outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
        item.active
          ? "scale-[1.02] shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_12px_24px_rgba(0,0,0,0.32)]"
          : "hover:brightness-110"
      )}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={item.title}
          loading={prioritizeImageLoading ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-cover rounded-full"
          onError={(event) => {
            (event.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />
      ) : isLiked ? (
        <div
          className="flex h-full w-full items-center justify-center rounded-full"
          style={{ backgroundColor: "hsl(254 84% 67%)" }}
        >
          <Heart className="h-5 w-5 fill-white text-white" />
        </div>
      ) : (
        <div
          className="flex h-full w-full items-center justify-center bg-white/[0.08] rounded-full"
        >
          {isAlbum ? (
            <Album className="h-5 w-5 text-white/70" />
          ) : item.type === "local" ? (
            <HardDrive className="h-5 w-5 text-white/70" />
          ) : item.type === "playlist" ? (
            <Library className="h-5 w-5 text-white/70" />
          ) : (
            <Music className="h-5 w-5 text-white/70" />
          )}
        </div>
      )}

      {!isArtist && !isLiked ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 rounded-b-full bg-black/28" />
      ) : null}

      <div
        className={cn(
          "absolute inset-0 rounded-full border pointer-events-none transition-colors duration-200",
          item.active
            ? "border-[hsl(var(--player-waveform)/0.8)]"
            : "border-white/8 group-hover:border-white/14"
        )}
      />

      {item.active ? (
        <div className="pointer-events-none absolute inset-0 z-20">
          <div className="absolute -left-1 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-[hsl(var(--player-waveform))]" />
        </div>
      ) : null}
    </button>
  );

  if (item.type === "liked") {
    return (
      <PlaylistContextMenu
        title={item.title}
        kind="liked"
        tracks={likedSongs}
        coverUrl={item.imageUrl}
      >
        {tile}
      </PlaylistContextMenu>
    );
  }

  if (item.type === "playlist" && item.playlistId) {
    const playlist = userPlaylists.find((entry) => entry.id === item.playlistId);

    return (
      <PlaylistContextMenu
        title={item.title}
        playlistId={item.playlistId}
        shareToken={item.playlistShareToken}
        coverUrl={item.imageUrl}
        kind={item.playlistKind === "tidal" ? "tidal" : "user"}
        visibility={playlist?.visibility}
        tracks={playlist?.tracks}
      >
        {tile}
      </PlaylistContextMenu>
    );
  }

  if (item.type === "album" && item.albumId) {
    return (
      <AlbumContextMenu
        albumId={item.albumId}
        title={item.title}
        artist={item.albumArtist || item.subtitle || "Unknown Artist"}
        coverUrl={item.imageUrl}
      >
        {tile}
      </AlbumContextMenu>
    );
  }

  if (item.type === "artist" && item.artistId) {
    return (
      <ArtistContextMenu
        artistId={item.artistId}
        artistName={item.title}
        artistImageUrl={item.imageUrl}
      >
        {tile}
      </ArtistContextMenu>
    );
  }

  return tile;
}
