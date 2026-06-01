import { type ReactNode, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useLikedSongs } from "@/contexts/LikedSongsContext";
import { useFavoriteArtists } from "@/contexts/FavoriteArtistsContext";
import { usePlayHistory } from "@/hooks/library/usePlayHistory";
import { useHomeFeeds } from "@/hooks/data/useHomeFeeds";
import { preloadAlbum } from "@/lib/track/trackContextPreload";
import { preloadArtistData } from "@/hooks/data/useArtistPageData";
import { buildAlbumPath } from "@/lib/ui/mediaNavigation";
import { useSavedAlbums } from "@/hooks/library/useSavedAlbums";
import { ChevronLeft, ChevronRight, AlertCircle, RefreshCw } from "@/lib/icons/lucide-wrapper";
import { PageTransition } from "@/components/layout/PageTransition";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/contexts/SettingsContext";
import { useResponsiveMediaCardCount } from "@/hooks/ui/useResponsiveMediaCardCount";
import { useCarousel } from "@/hooks/ui/useCarousel";
import { CarouselSection } from "@/components/carousel/CarouselSection";
import { ArtistCardWrapper, HomeAlbumCard, TrackCard } from "@/components/home/HomeMediaCards";
import { HOME_SECTION_CONFIG, type HomeSectionKey } from "@/lib/navigation/homeSections";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import { cn } from "@/lib/utils/utils";
import type { CarouselApi } from "@/hooks/ui/useCarousel";

function HomeSectionBlock({
  index,
  header,
  children,
}: {
  index: number;
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      data-home-section-index={index}
      className={cn("home-motion-section relative")}
    >
      <div className="relative z-10">{header}</div>
      <div className="relative z-10">
        {children}
      </div>
    </section>
  );
}

/* ── Section header with optional "See More" and reload button ── */
function SectionHeader({
  title,
  onViewAll,
  onReload,
  loading,
  viewAllLabel = "See More",
  onPageBack,
  onPageForward,
  canPageBack,
  canPageForward,
  showPager,
}: {
  title: string;
  onViewAll?: () => void;
  onReload?: () => void;
  loading?: boolean;
  viewAllLabel?: string;
  onPageBack?: () => void;
  onPageForward?: () => void;
  canPageBack?: boolean;
  canPageForward?: boolean;
  showPager?: boolean;
}) {
  return (
    <div className="home-section-header hover-desaturate-meta flex items-center justify-between">
      <h2 className="home-section-title text-white">{title}</h2>
      <div className="home-section-actions flex items-center gap-2">
        {onReload && (
          <button
            onClick={onReload}
            className="home-section-icon-button"
            title={`Refresh ${title}`}
            aria-label={`Refresh ${title}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        )}
        {showPager && (
          <>
            <button
              onClick={onPageBack}
              disabled={!canPageBack}
              className="home-section-icon-button"
              aria-label={`Previous ${title}`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={onPageForward}
              disabled={!canPageForward}
              className="home-section-icon-button"
              aria-label={`Next ${title}`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
        {onViewAll && (
          <button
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


const HOME_HERO_CTA_CLASS =
  "menu-sweep-hover website-form-control w-full h-12 border-white/10 bg-white/[0.03] px-4 text-sm font-semibold tracking-[-0.01em] text-foreground hover:bg-white/[0.05] hover:text-black focus-visible:text-black sm:px-5 sm:text-base 2xl:h-14 2xl:px-6";

function isVisibleShelfItemPriority(
  carousel: CarouselApi,
  sectionKey: string,
  itemIndex: number,
  itemCount: number,
) {
  const pageSize = Math.max(1, carousel.cardCount);
  const currentPage = carousel.getCurrentPage(sectionKey, itemCount);
  const visibleStart = currentPage * pageSize;
  const visibleEnd = visibleStart + pageSize;

  return itemIndex >= visibleStart && itemIndex < visibleEnd;
}

const HomePage = () => {
  const { user, loading: authLoading } = useAuth();
  const { getHistory } = usePlayHistory();
  const { isLiked, toggleLike } = useLikedSongs();
  const { favoriteArtists, loading: favoriteArtistsLoading } = useFavoriteArtists();
  const { isSaved: isAlbumSaved, toggleSavedAlbum } = useSavedAlbums();
  const { cardSize } = useSettings();
  const enableScrollLinkedHomeMotion = false;
  const { containerRef, collapsedCount: homeRowCardCount } = useResponsiveMediaCardCount(cardSize);
  const carousel = useCarousel(homeRowCardCount);
  const navigate = useNavigate();
  const {
    error,
    loaded,
    newReleases,
    recommendedAlbums,
    recommendedAlbumsPersonalized,
    recommendedArtists,
    recommendedArtistsPersonalized,
    recommendedTracks,
    recentTracks,
    reloadingSection,
    reloadSection,
    retryInitialLoad,
  } = useHomeFeeds({
    authLoading,
    favoriteArtists,
    favoriteArtistsLoading,
    getHistory,
    userId: user?.id,
  });

  useEffect(() => {
    if (!loaded) return;

    const timer = setTimeout(() => {
      // 1. Preload top recommended albums (first 3)
      recommendedAlbums.slice(0, 3).forEach((album) => {
        const path = buildAlbumPath({
          albumId: album.id,
          title: album.title,
          artistName: album.artist,
          source: album.source === "youtube-music" ? "youtube-music" : "qobuz",
        });
        preloadAlbum(album, path);
      });

      // 2. Preload top new releases (first 3)
      newReleases.slice(0, 3).forEach((album) => {
        const path = buildAlbumPath({
          albumId: album.id,
          title: album.title,
          artistName: album.artist,
          source: album.source === "youtube-music" ? "youtube-music" : "qobuz",
        });
        preloadAlbum(album, path);
      });

      // 3. Preload top recommended artists (first 3)
      recommendedArtists.slice(0, 3).forEach((artist) => {
        const normalizedArtistId = artist.source === "youtube-music" ? `ytm-${artist.id}` : artist.source === "qobuz" ? `qobuz-${artist.id}` : artist.id;
        preloadArtistData(artist.name, String(normalizedArtistId));
      });
    }, 1500);

    return () => clearTimeout(timer);
  }, [loaded, recommendedAlbums, newReleases, recommendedArtists]);

  const openSectionPage = (section: HomeSectionKey) => navigate(`/home-section/${section}`);
  const denseHomeShelf = homeRowCardCount >= 6;
  const favoriteArtistShelf = useMemo(
    () =>
      favoriteArtists.map((artist) => ({
        id: artist.artist_id,
        name: artist.artist_name,
        imageUrl: artist.artist_image_url || "/placeholder.svg",
        source: "tidal" as const,
      })),
    [favoriteArtists],
  );
  const scrollProgress = 0;
  const heroShift = enableScrollLinkedHomeMotion ? -scrollProgress * 22 : 0;
  const heroScale = enableScrollLinkedHomeMotion ? 1 - scrollProgress * 0.018 : 1;
  const heroOpacity = enableScrollLinkedHomeMotion ? 1 - scrollProgress * 0.12 : 1;

  const handleSectionReload = (section: HomeSectionKey) => {
    void reloadSection(section);
  };
  const showRecommendedAlbums = recommendedAlbums.length > 0;
  const showRecommendedArtists = recommendedArtists.length > 0;

  /** Keep replacements in sync so feed rows never sit empty while old content exits. */
  const wrapTrack = (track: ReactNode, contentKey: string) => {
    return (
      <div key={contentKey} className="home-section-carousel-swap-layer">
        {track}
      </div>
    );
  };

  if (
    loaded &&
    error &&
    recommendedTracks.length === 0 &&
    showRecommendedAlbums === false &&
    showRecommendedArtists === false &&
    recentTracks.length === 0
  ) {
    return (
      <PageTransition>
        <div className="bg-black hover-desaturate-page">
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <AlertCircle className="w-12 h-12 text-muted-foreground" />
            <p className="text-muted-foreground text-lg font-medium">Failed to load content</p>
            <Button
              variant="outline"
              onClick={() => {
                void retryInitialLoad();
              }}
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Try again
            </Button>
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div ref={containerRef} className="page-shell home-page-surface bg-black hover-desaturate-page">
        <section
          className="home-desktop-hero page-panel home-hero-panel relative isolate overflow-hidden border border-white/[0.04] px-4 py-5 sm:px-5 sm:py-6 md:px-7 md:py-7"
          style={{ opacity: heroOpacity, transform: `translateY(${heroShift}px) scale(${heroScale})` }}
        >
          <div
            aria-hidden="true"
            className="home-hero-ambient pointer-events-none absolute inset-0"
            style={{ opacity: 0.88, transform: "scale(1)" }}
          />
          <div className="relative w-full flex flex-col gap-6">
            <div className="w-full">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">
                {user ? "For You" : "Guest Mode"}
              </p>
              <h1 className="mt-3 text-[clamp(1.9rem,6vw,3.25rem)] font-black leading-[0.94] tracking-[-0.05em] text-white md:text-[clamp(2.4rem,4vw,4rem)] md:leading-[0.95] 2xl:text-[clamp(2.65rem,3.7vw,4.15rem)]">
                {user
                  ? "Fresh picks, recent plays, and artists worth revisiting."
                  : "Browse the catalog now. Sign in when you want Knobb to remember it."}
              </h1>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 items-end w-full">
              <p className="text-sm leading-6 text-white/66 sm:text-[15px] max-w-2xl">
                {user
                  ? "Knobb keeps the home feed close to your listening habits, then opens outward into new releases and deeper cuts."
                  : "You can explore releases, search artists, and play tracks without an account. Sign in when you want liked songs, playlists, library edits, and listening history to sync across sessions."}
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto shrink-0">
                {user ? (
                  <>
                    <Button
                      variant="outline"
                      className={cn(HOME_HERO_CTA_CLASS, "sm:w-auto min-w-[14rem]")}
                      onClick={() => navigate("/history")}
                    >
                      Open history
                    </Button>
                    <Button
                      variant="outline"
                      className={cn(HOME_HERO_CTA_CLASS, "sm:w-auto min-w-[14rem]")}
                      onClick={() => navigate("/browse")}
                    >
                      Browse new releases
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      className={cn(HOME_HERO_CTA_CLASS, "sm:w-auto min-w-[14rem]")}
                      onClick={() => navigate("/search")}
                    >
                      Search the catalog
                    </Button>
                    <Button
                      variant="outline"
                      className={cn(HOME_HERO_CTA_CLASS, "sm:w-auto min-w-[16rem]")}
                      onClick={() => navigate("/auth", { state: { from: APP_HOME_PATH } })}
                    >
                      Sign in to unlock library
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>


        {/* Favorite Artists */}
        {favoriteArtistShelf.length > 0 && (
          <HomeSectionBlock
            index={0}
            header={(
              <SectionHeader
                title="Your Favorite Artists"
                onViewAll={() => navigate("/favorite-artists")}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("favoriteartists", favoriteArtistShelf.length)}
                onPageBack={() => carousel.moveSectionPage("favoriteartists", favoriteArtistShelf.length, -1)}
                onPageForward={() => carousel.moveSectionPage("favoriteartists", favoriteArtistShelf.length, 1)}
                canPageBack={carousel.getCurrentPage("favoriteartists", favoriteArtistShelf.length) > 0}
                canPageForward={carousel.getCurrentPage("favoriteartists", favoriteArtistShelf.length) < carousel.getPageCount(favoriteArtistShelf.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={favoriteArtistShelf}
              sectionKey="favoriteartists"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey={`favoriteartists:${favoriteArtistShelf.length}:${favoriteArtistShelf[0]?.id ?? "empty"}:${favoriteArtistShelf[favoriteArtistShelf.length - 1]?.id ?? "empty"}`}
              renderItem={(artist, index) =>
                <div key={`favorite-artist-${artist.id}`}>
                  <ArtistCardWrapper
                    artist={artist}
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "favoriteartists",
                      index,
                      favoriteArtistShelf.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

        {/* Recommended Tracks (Tidal recommendations) */}
        {recommendedTracks.length > 0 && (
          <HomeSectionBlock
            index={favoriteArtistShelf.length > 0 ? 1 : 0}
            header={(
              <SectionHeader
                title={HOME_SECTION_CONFIG.recommended.title}
                onViewAll={carousel.canViewAll(recommendedTracks.length) ? () => openSectionPage("recommended") : undefined}
                onReload={() => handleSectionReload("recommended")}
                loading={reloadingSection === "recommended"}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("recommended", recommendedTracks.length)}
                onPageBack={() => carousel.moveSectionPage("recommended", recommendedTracks.length, -1)}
                onPageForward={() => carousel.moveSectionPage("recommended", recommendedTracks.length, 1)}
                canPageBack={carousel.getCurrentPage("recommended", recommendedTracks.length) > 0}
                canPageForward={carousel.getCurrentPage("recommended", recommendedTracks.length) < carousel.getPageCount(recommendedTracks.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={recommendedTracks}
              sectionKey="recommended"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey={`recommended:${recommendedTracks.length}:${recommendedTracks[0]?.id ?? "empty"}:${recommendedTracks[recommendedTracks.length - 1]?.id ?? "empty"}`}
              renderItem={(track, index) =>
                <div key={`rec-${track.id}`}>
                  <TrackCard
                    track={track}
                    tracks={recommendedTracks}
                    liked={isLiked(track.id)}
                    onToggleLike={() => {
                      void toggleLike(track);
                    }}
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "recommended",
                      index,
                      recommendedTracks.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

        {/* New Releases for You */}
        {newReleases.length > 0 && (
          <HomeSectionBlock
            index={favoriteArtistShelf.length > 0 ? 2 : 1}
            header={(
              <SectionHeader
                title={HOME_SECTION_CONFIG.newreleases.title}
                onViewAll={carousel.canViewAll(newReleases.length) ? () => openSectionPage("newreleases") : undefined}
                onReload={() => handleSectionReload("newreleases")}
                loading={reloadingSection === "newreleases"}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("newreleases", newReleases.length)}
                onPageBack={() => carousel.moveSectionPage("newreleases", newReleases.length, -1)}
                onPageForward={() => carousel.moveSectionPage("newreleases", newReleases.length, 1)}
                canPageBack={carousel.getCurrentPage("newreleases", newReleases.length) > 0}
                canPageForward={carousel.getCurrentPage("newreleases", newReleases.length) < carousel.getPageCount(newReleases.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={newReleases}
              sectionKey="newreleases"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey={`newreleases:${newReleases.length}:${newReleases[0]?.id ?? "empty"}:${newReleases[newReleases.length - 1]?.id ?? "empty"}`}
              renderItem={(album, index) =>
                <div key={`new-release-${album.id}`}>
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
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "newreleases",
                      index,
                      newReleases.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

        {/* Recently Played */}
        {recentTracks.length > 0 && (
          <HomeSectionBlock
            index={favoriteArtistShelf.length > 0 ? 3 : 2}
            header={(
              <SectionHeader
                title={HOME_SECTION_CONFIG.recent.title}
                onViewAll={carousel.canViewAll(recentTracks.length) ? () => openSectionPage("recent") : undefined}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("recent", recentTracks.length)}
                onPageBack={() => carousel.moveSectionPage("recent", recentTracks.length, -1)}
                onPageForward={() => carousel.moveSectionPage("recent", recentTracks.length, 1)}
                canPageBack={carousel.getCurrentPage("recent", recentTracks.length) > 0}
                canPageForward={carousel.getCurrentPage("recent", recentTracks.length) < carousel.getPageCount(recentTracks.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={recentTracks}
              sectionKey="recent"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey="recent"
              renderItem={(track, index) =>
                <div key={`recent-${track.id}-${index}`}>
                  <TrackCard
                    track={track}
                    tracks={recentTracks}
                    liked={isLiked(track.id)}
                    onToggleLike={() => {
                      void toggleLike(track);
                    }}
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "recent",
                      index,
                      recentTracks.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

        {/* Recommended Albums */}
        {showRecommendedAlbums && (
          <HomeSectionBlock
            index={favoriteArtistShelf.length > 0 ? 4 : 3}
            header={(
              <SectionHeader
                title={HOME_SECTION_CONFIG.recalbums.title}
                onViewAll={carousel.canViewAll(recommendedAlbums.length) ? () => openSectionPage("recalbums") : undefined}
                onReload={() => handleSectionReload("recalbums")}
                loading={reloadingSection === "recalbums"}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("recalbums", recommendedAlbums.length)}
                onPageBack={() => carousel.moveSectionPage("recalbums", recommendedAlbums.length, -1)}
                onPageForward={() => carousel.moveSectionPage("recalbums", recommendedAlbums.length, 1)}
                canPageBack={carousel.getCurrentPage("recalbums", recommendedAlbums.length) > 0}
                canPageForward={carousel.getCurrentPage("recalbums", recommendedAlbums.length) < carousel.getPageCount(recommendedAlbums.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={recommendedAlbums}
              sectionKey="recalbums"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey={`recalbums:${recommendedAlbums.length}:${recommendedAlbums[0]?.id ?? "empty"}:${recommendedAlbums[recommendedAlbums.length - 1]?.id ?? "empty"}`}
              renderItem={(album, index) =>
                <div key={`recalbum-${album.id}`}>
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
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "recalbums",
                      index,
                      recommendedAlbums.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

        {/* Recommended Artists */}
        {showRecommendedArtists && (
          <HomeSectionBlock
            index={favoriteArtistShelf.length > 0 ? 5 : 4}
            header={(
              <SectionHeader
                title={HOME_SECTION_CONFIG.recartists.title}
                onViewAll={carousel.canViewAll(recommendedArtists.length) ? () => openSectionPage("recartists") : undefined}
                onReload={() => handleSectionReload("recartists")}
                loading={reloadingSection === "recartists"}
                viewAllLabel="See More"
                showPager={carousel.shouldShowPager("recartists", recommendedArtists.length)}
                onPageBack={() => carousel.moveSectionPage("recartists", recommendedArtists.length, -1)}
                onPageForward={() => carousel.moveSectionPage("recartists", recommendedArtists.length, 1)}
                canPageBack={carousel.getCurrentPage("recartists", recommendedArtists.length) > 0}
                canPageForward={carousel.getCurrentPage("recartists", recommendedArtists.length) < carousel.getPageCount(recommendedArtists.length) - 1}
              />
            )}
          >
            <CarouselSection
              items={recommendedArtists}
              sectionKey="recartists"
              carousel={carousel}
              overscanPages={0}
              wrapTrack={wrapTrack}
              contentKey={`recartists:${recommendedArtists.length}:${recommendedArtists[0]?.id ?? "empty"}:${recommendedArtists[recommendedArtists.length - 1]?.id ?? "empty"}`}
              renderItem={(artist, index) =>
                <div key={`rec-art-${artist.id}`}>
                  <ArtistCardWrapper
                    artist={artist}
                    isPriority={isVisibleShelfItemPriority(
                      carousel,
                      "recartists",
                      index,
                      recommendedArtists.length,
                    )}
                    lightweight={denseHomeShelf}
                  />
                </div>
              }
            />
          </HomeSectionBlock>
        )}

      </div>
    </PageTransition>
  );
};

export default HomePage;
