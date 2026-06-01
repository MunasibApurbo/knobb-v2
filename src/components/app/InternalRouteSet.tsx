import { Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { RouteLoadingFallback } from "@/components/app/RouteLoadingFallback";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

function renderPlainRoute(route: InternalRouteDefinition) {
  const RouteComponent = route.component;
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <RouteComponent />
    </Suspense>
  );
}

export function InternalRouteSet({
  routeDefinitions,
}: {
  routeDefinitions: InternalRouteDefinition[];
}) {
  return (
    <Routes>
      {routeDefinitions.map((route) => (
        <Route key={route.path} path={route.path} element={renderPlainRoute(route)} />
      ))}
    </Routes>
  );
}
