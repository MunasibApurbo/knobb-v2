import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { PlayerProvider } from "@/contexts/PlayerContext";
import { LikedSongsProvider } from "@/contexts/LikedSongsContext";
import { SearchProvider } from "@/contexts/SearchContext";
import { FavoriteArtistsProvider } from "@/contexts/FavoriteArtistsContext";
import { LocalFilesProvider } from "@/contexts/LocalFilesContext";
import { MetadataProvider } from "@/components/metadata/MetadataProvider";
import { AppBootReadySignal } from "@/components/app/RouteLoadingFallback";
import { FavoritePlaylistsProvider } from "@/hooks/library/useFavoritePlaylists";
import { PlaylistsProvider } from "@/hooks/library/usePlaylists";
import { SavedAlbumsProvider } from "@/hooks/library/useSavedAlbums";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";
import { readStartupPerformanceBudget, scheduleBackgroundTask } from "@/lib/utils/performanceProfile";
import { warmInternalRouteModulesInBackground } from "@/lib/navigation/routePreload";
import { ShellRouteSet } from "@/components/app/ShellRouteSet";

function InternalRouteWarmupEffect() {
  const location = useLocation();

  useEffect(() => {
    const startupBudget = readStartupPerformanceBudget();
    if (!startupBudget.canPreloadLikelyRoutes) {
      return;
    }

    return scheduleBackgroundTask(() => {
      void warmInternalRouteModulesInBackground(location.pathname).catch(() => undefined);
    }, 1800);
  }, [location.pathname]);

  return null;
}

export default function FullAppSurface({
  routeDefinitions,
}: {
  routeDefinitions: InternalRouteDefinition[];
}) {
  return (
    <>
      <AppBootReadySignal />
      <LocalFilesProvider>
        <PlayerProvider>
          <LikedSongsProvider>
            <FavoriteArtistsProvider>
              <SavedAlbumsProvider>
                <FavoritePlaylistsProvider>
                  <PlaylistsProvider>
                    <MetadataProvider>
                      <SearchProvider>
                        <InternalRouteWarmupEffect />
                        <ShellRouteSet routeDefinitions={routeDefinitions} />
                      </SearchProvider>
                    </MetadataProvider>
                  </PlaylistsProvider>
                </FavoritePlaylistsProvider>
              </SavedAlbumsProvider>
            </FavoriteArtistsProvider>
          </LikedSongsProvider>
        </PlayerProvider>
      </LocalFilesProvider>
    </>
  );
}
