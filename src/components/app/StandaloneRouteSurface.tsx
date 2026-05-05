import { MetadataProvider } from "@/components/metadata/MetadataProvider";
import { AppBootReadySignal } from "@/components/app/RouteLoadingFallback";
import { InternalRouteSet } from "@/components/app/InternalRouteSet";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

export default function StandaloneRouteSurface({
  routeDefinitions,
}: {
  routeDefinitions: InternalRouteDefinition[];
}) {
  return (
    <>
      <AppBootReadySignal />
      <MetadataProvider>
        <InternalRouteSet routeDefinitions={routeDefinitions} />
      </MetadataProvider>
    </>
  );
}
