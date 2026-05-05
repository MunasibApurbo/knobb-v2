import { Routes, Route } from "react-router-dom";
import type { InternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

function renderPlainRoute(route: InternalRouteDefinition) {
  const RouteComponent = route.component;
  return <RouteComponent />;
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
