import { ChevronsLeft, Compass, Search, X } from "@/lib/icons/lucide-wrapper";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { BrandLogo } from "@/components/brand/BrandLogo";
import { useSidebarCollapsed } from "@/contexts/SidebarContext";
import { LibraryCollection } from "@/components/library/LibraryCollection";
import { SidebarCollapsedRail } from "@/components/sidebar/SidebarCollapsedRail";
import { SidebarOverflowMenu } from "@/components/sidebar/SidebarOverflowMenu";
import { useSidebarLibraryItems } from "@/components/sidebar/useSidebarLibraryItems";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useFavoritePlaylists } from "@/hooks/library/useFavoritePlaylists";
import { usePlaylists } from "@/hooks/library/usePlaylists";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { preloadRouteModule } from "@/lib/navigation/routePreload";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import { useOptionalPlayer } from "@/contexts/PlayerContext";
import { getTrackArtworkUrl } from "@/lib/track/trackArtwork";

export function AppSidebar() {
  const { t } = useLanguage();
  const { likedSongs } = useLikedSongs();
  const { savedAlbums } = useSavedAlbums();
  const { favoriteArtists } = useFavoriteArtists();
  const { favoritePlaylists } = useFavoritePlaylists();
  const { playlists: userPlaylists } = usePlaylists();
  const { collapsed, expandPanel, setCollapsed } = useSidebarCollapsed();
  const { sidebarStyle } = useSettings();
  const player = useOptionalPlayer();
  const currentTrack = player?.currentTrack;
  const artworkUrl = currentTrack ? getTrackArtworkUrl(currentTrack) : null;
  const showArtworkShell = sidebarStyle === "artwork";
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarSearchOpen, setSidebarSearchOpen] = useState(false);
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const preloadBrowse = useCallback(() => {
    void preloadRouteModule("/browse");
  }, []);

  const preloadHome = useCallback(() => {
    void preloadRouteModule(APP_HOME_PATH);
  }, []);

  const navigateHome = useCallback(() => {
    try {
      window.localStorage.setItem("last-route", APP_HOME_PATH);
    } catch {
      // Ignore storage failures.
    }
    void preloadRouteModule(APP_HOME_PATH);
    navigate(APP_HOME_PATH);
  }, [navigate]);

  const navigateToSearchPage = useCallback((query?: string) => {
    const trimmedQuery = query?.trim() ?? "";
    setSidebarSearchOpen(false);
    setSidebarSearchQuery("");
    void preloadRouteModule("/search");
    navigate(trimmedQuery ? `/search?q=${encodeURIComponent(trimmedQuery)}` : "/search");
  }, [navigate]);

  useEffect(() => {
    if (!sidebarSearchOpen) return;
    inputRef.current?.focus();
  }, [sidebarSearchOpen]);

  useEffect(() => {
    if (location.pathname === "/search") {
      setSidebarSearchOpen(false);
      setSidebarSearchQuery("");
      return;
    }
  }, [location.pathname]);

  const openSavedAlbum = useCallback(
    (album: { album_id: number; album_title: string; album_artist: string; album_cover_url: string | null }) => {
      const params = new URLSearchParams({
        title: album.album_title,
        artist: album.album_artist,
      });
      if (album.album_cover_url) params.set("cover", album.album_cover_url);
      navigate(`/album/qobuz-${album.album_id}?${params.toString()}`);
    },
    [navigate],
  );

  const compactLibraryItems = useSidebarLibraryItems({
    favoriteArtists,
    favoritePlaylists,
    filter: "all",
    librarySearch: "",
    librarySort: "recents",
    likedSongs,
    navigate,
    openSavedAlbum,
    pathname: location.pathname,
    search: location.search,
    savedAlbums,
    userPlaylists,
  });

  const SIDEBAR_LUCID_BUTTON_CLASS =
    "menu-sweep-hover relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/8 bg-white/[0.03] supports-[backdrop-filter]:bg-white/[0.01] supports-[backdrop-filter]:backdrop-blur-xl text-white/70 transition-[background-color,border-color,color,transform] hover:border-white/14 hover:bg-white/[0.06] hover:text-white";

  const isFullSearchPage = location.pathname === "/search";
  const sidebarRowActionButtonClassName = SIDEBAR_LUCID_BUTTON_CLASS;

  if (collapsed) {
    return (
      <SidebarCollapsedRail
        expandPanel={expandPanel}
        items={compactLibraryItems}
        navigate={navigate}
        onOpenSearch={navigateToSearchPage}
      />
    );
  }

  return (
    <div className={`desktop-shell-sidebar sidebar-shell sidebar-shell-${sidebarStyle} shell-black-chrome relative isolate flex h-full w-full flex-col overflow-hidden chrome-bar transition-colors duration-1000`}>
      <section className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {showArtworkShell && artworkUrl ? (
          <span className="absolute inset-0">
            <span className="shell-artwork-wash sidebar-shell-artwork-wash">
              <img
                src={artworkUrl}
                alt=""
                loading="eager"
                decoding="async"
              />
            </span>
          </span>
        ) : null}
        <span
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
      </section>

      <div className="flex h-12 shrink-0 items-center justify-between pl-4 pr-4 mt-4 relative z-10">
          <button
            type="button"
            onClick={navigateHome}
            onMouseEnter={preloadHome}
            onFocus={preloadHome}
            onPointerDown={preloadHome}
            className="flex items-center gap-4 pl-4"
            aria-label={t("nav.home")}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-visible">
              <BrandLogo markClassName="h-7 w-7" />
            </span>
            <span className="truncate text-lg font-black tracking-tighter text-foreground leading-7">
              KNOBB
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="group sidebar-control icon-swipe-hover rotate-on-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0"
              title={t("sidebar.yourLibrary")}
              onClick={() => setCollapsed(true)}
            >
              <ChevronsLeft className="h-5 w-5 transition-transform duration-300 group-hover:-translate-x-0.5" absoluteStrokeWidth />
            </button>
            <SidebarOverflowMenu
              align="end"
              buttonClassName="group sidebar-control icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0"
            />
          </div>
        </div>

        {!isFullSearchPage ? (
          <div className="relative flex h-12 shrink-0 items-center gap-2 pl-4 pr-4 mt-2">
             {sidebarSearchOpen ? (
              <div
                className="group relative flex h-9 min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-full border border-white/8 bg-white/[0.04] px-3 text-[hsl(var(--dynamic-accent-foreground))]"
                onMouseEnter={() => void preloadRouteModule("/search")}
              >
                <span
                  className="absolute inset-0"
                  style={{ backgroundColor: "hsl(var(--player-waveform))" }}
                  aria-hidden="true"
                />
                <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center">
                  <Search className="h-4.5 w-4.5" />
                </span>
                <Input
                  ref={inputRef}
                  value={sidebarSearchQuery}
                  onChange={(event) => setSidebarSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      navigateToSearchPage(sidebarSearchQuery);
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setSidebarSearchOpen(false);
                      setSidebarSearchQuery("");
                    }
                  }}
                  placeholder={t("nav.search")}
                  className="relative z-10 h-auto min-w-0 border-0 bg-transparent p-0 text-sm font-semibold leading-none text-[hsl(var(--dynamic-accent-foreground))] placeholder:text-[hsl(var(--dynamic-accent-foreground)/0.62)] focus-visible:ring-0 focus-visible:ring-offset-0"
                />
                <button
                  type="button"
                  className="group menu-sweep-hover relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[hsl(var(--dynamic-accent-foreground)/0.72)] transition-colors hover:bg-black/10 hover:text-[hsl(var(--dynamic-accent-foreground))]"
                  onClick={() => {
                    setSidebarSearchOpen(false);
                    setSidebarSearchQuery("");
                  }}
                  aria-label={t("common.close")}
                >
                  <X className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="menu-sweep-hover group relative flex h-9 min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-full border border-white/5 bg-white/[0.03] pl-3 text-left text-white/70 transition-all hover:border-white/12 hover:bg-white/[0.06] hover:text-white"
                onClick={() => setSidebarSearchOpen(true)}
                onMouseEnter={() => void preloadRouteModule("/search")}
                onFocus={() => void preloadRouteModule("/search")}
                onPointerDown={() => void preloadRouteModule("/search")}
                aria-label={t("nav.search")}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center text-white/50 group-hover:text-white transition-colors">
                  <Search className="h-4.5 w-4.5" />
                </span>
                <span className="truncate text-xs font-semibold tracking-tight">
                  {t("nav.search")}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`group sidebar-control icon-swipe-hover relative h-9 w-9 overflow-hidden rounded-full border-0 bg-transparent flex items-center justify-center shrink-0 ${
                location.pathname === "/browse"
                  ? sidebarSearchOpen
                    ? "text-[hsl(var(--player-waveform))] bg-white/[0.08]"
                    : "text-[hsl(var(--player-waveform))] bg-white/[0.08]"
                  : "text-white/70 hover:text-white"
              }`}
              title={t("nav.browse")}
              onClick={() => {
                setSidebarSearchOpen(false);
                void preloadRouteModule("/browse");
                navigate("/browse");
              }}
              onMouseEnter={preloadBrowse}
              onFocus={preloadBrowse}
              onPointerDown={preloadBrowse}
            >
              <Compass className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" absoluteStrokeWidth />
            </button>
          </div>
        ) : null}

        <LibraryCollection className="min-h-0 flex-1 relative z-10" />
    </div>
  );
}
