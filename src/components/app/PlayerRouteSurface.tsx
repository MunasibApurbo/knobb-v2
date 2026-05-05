import { PlayerProvider } from "@/contexts/PlayerContext";
import { MetadataProvider } from "@/components/metadata/MetadataProvider";
import { AppBootReadySignal } from "@/components/app/RouteLoadingFallback";
import { InternalRouteSet } from "@/components/app/InternalRouteSet";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

export default function PlayerRouteSurface({
  routeDefinitions,
}: {
  routeDefinitions: InternalRouteDefinition[];
}) {
  return (
    <>
      <AppBootReadySignal />
      <PlayerProvider>
        <MetadataProvider>
          <InternalRouteSet routeDefinitions={routeDefinitions} />
        </MetadataProvider>
      </PlayerProvider>
    </>
  );
}
