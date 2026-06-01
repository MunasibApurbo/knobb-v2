import { getInternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";
import { APP_HOME_PATH, PUBLIC_HOME_PATH } from "@/lib/navigation/routes";

type RouteModuleLoader = () => Promise<unknown>;

const internalAppLoader: RouteModuleLoader = () => import("@/InternalApp");

const inflightRoutePreloads = new Map<string, Promise<void>>();
const completedRoutePreloads = new Set<string>();
let internalRouteWarmupPromise: Promise<void> | null = null;
const warmedInternalRoutePaths = new Set<string>();
const BASE_BACKGROUND_ROUTE_PATHS = [
  APP_HOME_PATH,
  "/browse",
  "/search",
  "/artist/warmup",
  "/album/warmup",
] as const;
const LIBRARY_BACKGROUND_ROUTE_PATHS = [
  ...BASE_BACKGROUND_ROUTE_PATHS,
  "/library",
  "/liked",
  "/history",
] as const;
const ACCOUNT_BACKGROUND_ROUTE_PATHS = [
  ...BASE_BACKGROUND_ROUTE_PATHS,
  "/settings",
  "/profile",
  "/notifications",
] as const;
const MAX_BACKGROUND_ROUTE_WARMUPS = 4;

function waitForBackgroundSlot(timeout = 1400) {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }

    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => resolve(), { timeout });
      return;
    }

    const delay = Number.isFinite(timeout) ? Math.max(0, timeout) : 0;
    window.setTimeout(resolve, delay);
  });
}

export function normalizePathname(pathname: string) {
  if (!pathname) return PUBLIC_HOME_PATH;

  if (pathname.startsWith("http://") || pathname.startsWith("https://")) {
    try {
      return new URL(pathname).pathname || PUBLIC_HOME_PATH;
    } catch {
      return PUBLIC_HOME_PATH;
    }
  }

  const [pathOnly] = pathname.split(/[?#]/, 1);
  return pathOnly || PUBLIC_HOME_PATH;
}

export function getPreloadablePathname(target: string | URL | null | undefined) {
  if (!target) return null;

  if (target instanceof URL) {
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return null;
    }

    if (typeof window !== "undefined" && target.origin !== window.location.origin) {
      return null;
    }

    return normalizePathname(target.pathname);
  }

  const trimmedTarget = target.trim();
  if (
    trimmedTarget.length === 0 ||
    trimmedTarget.startsWith("#") ||
    trimmedTarget.startsWith("mailto:") ||
    trimmedTarget.startsWith("tel:") ||
    trimmedTarget.startsWith("javascript:")
  ) {
    return null;
  }

  if (trimmedTarget.startsWith("http://") || trimmedTarget.startsWith("https://")) {
    try {
      return getPreloadablePathname(new URL(trimmedTarget));
    } catch {
      return null;
    }
  }

  return normalizePathname(trimmedTarget);
}

function getRouteLoader(pathname: string) {
  return getInternalRouteDefinition(pathname).load;
}

function getRouteLoaders(pathname: string) {
  if (pathname === PUBLIC_HOME_PATH) {
    return [internalAppLoader, getRouteLoader(APP_HOME_PATH)];
  }

  return [internalAppLoader, getRouteLoader(pathname)];
}

function getLikelyWarmRoutePaths(currentPathname: string) {
  if (currentPathname === PUBLIC_HOME_PATH) {
    return LIBRARY_BACKGROUND_ROUTE_PATHS;
  }

  if (
    currentPathname.startsWith("/settings") ||
    currentPathname.startsWith("/profile") ||
    currentPathname.startsWith("/notifications")
  ) {
    return ACCOUNT_BACKGROUND_ROUTE_PATHS;
  }

  if (
    currentPathname === APP_HOME_PATH ||
    currentPathname.startsWith("/browse") ||
    currentPathname.startsWith("/search") ||
    currentPathname.startsWith("/liked") ||
    currentPathname.startsWith("/history")
  ) {
    return LIBRARY_BACKGROUND_ROUTE_PATHS;
  }

  return BASE_BACKGROUND_ROUTE_PATHS;
}

export function preloadRouteModule(pathname: string) {
  const normalizedPathname = normalizePathname(pathname);
  if (completedRoutePreloads.has(normalizedPathname)) {
    return Promise.resolve();
  }

  const existing = inflightRoutePreloads.get(normalizedPathname);
  if (existing) {
    return existing;
  }

  const preloadPromise = Promise.allSettled(getRouteLoaders(normalizedPathname).map((load) => load()))
    .then((results) => {
      if (results.every((result) => result.status === "fulfilled")) {
        completedRoutePreloads.add(normalizedPathname);
      }
      return undefined;
    })
    .finally(() => {
      inflightRoutePreloads.delete(normalizedPathname);
    });

  inflightRoutePreloads.set(normalizedPathname, preloadPromise);
  return preloadPromise;
}

export function preloadHrefRoute(target: string | URL | null | undefined) {
  const pathname = getPreloadablePathname(target);
  if (!pathname) {
    return Promise.resolve();
  }

  return preloadRouteModule(pathname);
}

export function warmInternalRouteModulesInBackground(currentPathname = APP_HOME_PATH) {
  if (internalRouteWarmupPromise) {
    return internalRouteWarmupPromise;
  }

  internalRouteWarmupPromise = (async () => {
    const normalizedPathname = normalizePathname(currentPathname);
    const warmRoutePaths = getLikelyWarmRoutePaths(normalizedPathname)
      .filter((pathname) => pathname !== normalizedPathname)
      .filter((pathname) => !completedRoutePreloads.has(pathname) && !warmedInternalRoutePaths.has(pathname))
      .slice(0, MAX_BACKGROUND_ROUTE_WARMUPS);

    for (const pathname of warmRoutePaths) {
      await waitForBackgroundSlot();
      warmedInternalRoutePaths.add(pathname);
      await preloadRouteModule(pathname).catch(() => undefined);
      if (!completedRoutePreloads.has(pathname)) {
        warmedInternalRoutePaths.delete(pathname);
      }
    }
  })().finally(() => {
    internalRouteWarmupPromise = null;
  });

  return internalRouteWarmupPromise;
}
