import { lazy, type ComponentType } from "react";
import { APP_HOME_PATH } from "@/lib/navigation/routes";

type AppPageModule = {
  default: ComponentType;
};

type AppRouteGuard = "auth" | "admin";
export type AppRouteSurface = "shell" | "standalone" | "player";

type AppRouteDefinitionInput = {
  path: string;
  matches: (pathname: string) => boolean;
  load: () => Promise<AppPageModule>;
  guard?: AppRouteGuard;
  surface?: AppRouteSurface;
};

export type InternalRouteDefinition = AppRouteDefinitionInput & {
  component: ComponentType;
  load: () => Promise<AppPageModule>;
  surface: AppRouteSurface;
};

function createInternalRouteDefinition(input: AppRouteDefinitionInput): InternalRouteDefinition {
  let modulePromise: Promise<AppPageModule> | null = null;
  const load = () => {
    if (!modulePromise) {
      modulePromise = input.load();
    }
    return modulePromise;
  };

  return {
    ...input,
    component: lazy(load),
    load,
    surface: input.surface ?? "shell",
  };
}

export const internalRouteDefinitions: InternalRouteDefinition[] = [
  createInternalRouteDefinition({
    path: APP_HOME_PATH,
    matches: (pathname) => pathname === APP_HOME_PATH,
    load: () => import("@/pages/discovery/HomePage"),
  }),
  createInternalRouteDefinition({
    path: "/album/:id",
    matches: (pathname) => pathname.startsWith("/album/"),
    load: () => import("@/pages/catalog/AlbumPage"),
  }),
  createInternalRouteDefinition({
    path: "/playlist/:id",
    matches: (pathname) => pathname.startsWith("/playlist/"),
    load: () => import("@/pages/catalog/PlaylistPage"),
  }),
  createInternalRouteDefinition({
    path: "/my-playlist/:id",
    matches: (pathname) => pathname.startsWith("/my-playlist/"),
    load: () => import("@/pages/catalog/UserPlaylistPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/shared-playlist/:token",
    matches: (pathname) => pathname.startsWith("/shared-playlist/"),
    load: () => import("@/pages/catalog/SharedPlaylistPage"),
  }),
  createInternalRouteDefinition({
    path: "/track/:trackId",
    matches: (pathname) => pathname.startsWith("/track/"),
    load: () => import("@/pages/app/TrackSharePage"),
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/embed/track/:trackId",
    matches: (pathname) => pathname.startsWith("/embed/track/"),
    load: () => import("@/pages/app/TrackEmbedPage"),
    surface: "player",
  }),
  createInternalRouteDefinition({
    path: "/embed-player/track/:trackId",
    matches: (pathname) => pathname.startsWith("/embed-player/track/"),
    load: () => import("@/pages/app/TrackEmbedPage"),
    surface: "player",
  }),
  createInternalRouteDefinition({
    path: "/search",
    matches: (pathname) => pathname.startsWith("/search"),
    load: () => import("@/pages/discovery/SearchPage"),
  }),
  createInternalRouteDefinition({
    path: "/mix/:mixId",
    matches: (pathname) => pathname.startsWith("/mix/"),
    load: () => import("@/pages/catalog/TrackMixPage"),
  }),
  createInternalRouteDefinition({
    path: "/artist/:id/mix",
    matches: (pathname) => pathname.startsWith("/artist/") && pathname.endsWith("/mix"),
    load: () => import("@/pages/catalog/ArtistMixPage"),
  }),
  createInternalRouteDefinition({
    path: "/artist/:id/section/:section",
    matches: (pathname) => pathname.startsWith("/artist/") && pathname.includes("/section/"),
    load: () => import("@/pages/catalog/ArtistSectionPage"),
  }),
  createInternalRouteDefinition({
    path: "/artist/:id",
    matches: (pathname) => pathname.startsWith("/artist/"),
    load: () => import("@/pages/catalog/ArtistPage"),
  }),
  createInternalRouteDefinition({
    path: "/genre",
    matches: (pathname) => pathname.startsWith("/genre"),
    load: () => import("@/pages/discovery/GenrePage"),
  }),
  createInternalRouteDefinition({
    path: "/browse/artistgrid/:sheetId",
    matches: (pathname) => pathname.startsWith("/browse/artistgrid/"),
    load: () => import("@/pages/app/ArtistGridTrackerPage"),
  }),
  createInternalRouteDefinition({
    path: "/browse/section/:sectionId",
    matches: (pathname) => pathname.startsWith("/browse/section/"),
    load: () => import("@/pages/discovery/BrowseSectionPage"),
  }),
  createInternalRouteDefinition({
    path: "/browse/artistgrid",
    matches: (pathname) => pathname === "/browse/artistgrid",
    load: () => import("@/pages/app/ArtistGridPage"),
  }),
  createInternalRouteDefinition({
    path: "/browse",
    matches: (pathname) => pathname.startsWith("/browse"),
    load: () => import("@/pages/discovery/BrowsePage"),
  }),
  createInternalRouteDefinition({
    path: "/home-section/:section",
    matches: (pathname) => pathname.startsWith("/home-section/"),
    load: () => import("@/pages/discovery/HomeSectionPage"),
  }),
  createInternalRouteDefinition({
    path: "/liked",
    matches: (pathname) => pathname.startsWith("/liked"),
    load: () => import("@/pages/catalog/LikedSongsPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/local-files",
    matches: (pathname) => pathname.startsWith("/local-files"),
    load: () => import("@/pages/catalog/LocalFilesPage"),
  }),
  createInternalRouteDefinition({
    path: "/library",
    matches: (pathname) => pathname.startsWith("/library"),
    load: () => import("@/pages/app/HistoryPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/history",
    matches: (pathname) => pathname.startsWith("/history"),
    load: () => import("@/pages/app/HistoryPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/auth",
    matches: (pathname) => pathname.startsWith("/auth"),
    load: () => import("@/pages/auth/AuthPage"),
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/settings",
    matches: (pathname) => pathname.startsWith("/settings"),
    load: () => import("@/pages/app/SettingsPage"),
  }),
  createInternalRouteDefinition({
    path: "/stats",
    matches: (pathname) => pathname.startsWith("/stats"),
    load: () => import("@/pages/app/ListeningStatsPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/favorite-artists",
    matches: (pathname) => pathname.startsWith("/favorite-artists"),
    load: () => import("@/pages/catalog/FavoriteArtistsPage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/notifications",
    matches: (pathname) => pathname.startsWith("/notifications"),
    load: () => import("@/pages/app/NotificationsPage"),
  }),
  createInternalRouteDefinition({
    path: "/profile",
    matches: (pathname) => pathname.startsWith("/profile"),
    load: () => import("@/pages/app/ProfilePage"),
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/admin",
    matches: (pathname) => pathname.startsWith("/admin"),
    load: () => import("@/pages/app/AdminPage"),
    guard: "admin",
  }),
  createInternalRouteDefinition({
    path: "/legal/privacy",
    matches: (pathname) => pathname === "/legal/privacy",
    load: () => import("@/pages/legal/PrivacyPage"),
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/legal/terms",
    matches: (pathname) => pathname === "/legal/terms",
    load: () => import("@/pages/legal/TermsPage"),
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/legal/cookies",
    matches: (pathname) => pathname === "/legal/cookies",
    load: () => import("@/pages/legal/CookiesPage"),
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "*",
    matches: () => true,
    load: () => import("@/pages/app/NotFound"),
    surface: "standalone",
  }),
];

export function getInternalRouteDefinition(pathname: string) {
  return internalRouteDefinitions.find((route) => route.matches(pathname)) ?? internalRouteDefinitions[internalRouteDefinitions.length - 1];
}
