import { Suspense, lazy } from "react";
import { useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import {
  getInternalRouteDefinition,
  internalRouteDefinitions,
  type AppRouteSurface,
} from "@/lib/navigation/internalRouteRegistry";
import { useDeferredMount } from "@/lib/utils/performanceProfile";
import FullAppSurface from "@/components/app/FullAppSurface";
import PlayerRouteSurface from "@/components/app/PlayerRouteSurface";
import StandaloneRouteSurface from "@/components/app/StandaloneRouteSurface";

const shellRouteDefinitions = internalRouteDefinitions.filter((route) => route.surface === "shell");
const playerRouteDefinitions = internalRouteDefinitions.filter((route) => route.surface === "player");
const standaloneRouteDefinitions = internalRouteDefinitions.filter((route) => route.surface === "standalone");

const DeferredSonnerToaster = lazy(async () => {
  const module = await import("@/components/ui/sonner");
  return { default: module.Toaster };
});

export default function InternalApp() {
  const location = useLocation();
  const routeSurface: AppRouteSurface = getInternalRouteDefinition(location.pathname).surface;
  const deferredChromeReady = useDeferredMount(1500);
  const showDeferredToaster = deferredChromeReady && routeSurface === "shell";

  return (
    <>
      {showDeferredToaster ? (
        <Suspense fallback={null}>
          <DeferredSonnerToaster />
        </Suspense>
      ) : null}
      <AuthProvider>
        <LanguageProvider>
          <SettingsProvider>
            {routeSurface === "shell" ? (
              <FullAppSurface routeDefinitions={shellRouteDefinitions} />
            ) : routeSurface === "player" ? (
              <PlayerRouteSurface routeDefinitions={playerRouteDefinitions} />
            ) : (
              <StandaloneRouteSurface routeDefinitions={standaloneRouteDefinitions} />
            )}
          </SettingsProvider>
        </LanguageProvider>
      </AuthProvider>
    </>
  );
}
