import { Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { RouteLoadingFallback } from "@/components/app/RouteLoadingFallback";
import { RequireAdmin, RequireAuth } from "@/components/auth/RequireAuth";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

function renderDeferredRoute(route: InternalRouteDefinition) {
  const RouteComponent = route.component;
  const page = (
    <Suspense fallback={null}>
      <RouteComponent />
    </Suspense>
  );

  if (route.guard === "admin") {
    return <RequireAdmin>{page}</RequireAdmin>;
  }

  if (route.guard === "auth") {
    return <RequireAuth>{page}</RequireAuth>;
  }

  return page;
}

export function ShellRouteSet({
  routeDefinitions,
}: {
  routeDefinitions: InternalRouteDefinition[];
}) {
  return (
    <Routes>
      <Route element={<Layout />}>
        {routeDefinitions.map((route) => (
          <Route key={route.path} path={route.path} element={renderDeferredRoute(route)} />
        ))}
      </Route>
    </Routes>
  );
}
