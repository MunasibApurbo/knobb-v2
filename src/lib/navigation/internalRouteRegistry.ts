import type { ComponentType } from "react";
import { APP_HOME_PATH } from "@/lib/navigation/routes";
import AlbumPage from "@/pages/catalog/AlbumPage";
import ArtistGridPage from "@/pages/app/ArtistGridPage";
import ArtistGridTrackerPage from "@/pages/app/ArtistGridTrackerPage";
import ArtistMixPage from "@/pages/catalog/ArtistMixPage";
import ArtistPage from "@/pages/catalog/ArtistPage";
import AuthPage from "@/pages/auth/AuthPage";
import BrowsePage from "@/pages/discovery/BrowsePage";
import CookiesPage from "@/pages/legal/CookiesPage";
import FavoriteArtistsPage from "@/pages/catalog/FavoriteArtistsPage";
import GenrePage from "@/pages/discovery/GenrePage";
import HistoryPage from "@/pages/app/HistoryPage";
import HomeSectionPage from "@/pages/discovery/HomeSectionPage";
import HomePage from "@/pages/discovery/HomePage";
import LikedSongsPage from "@/pages/catalog/LikedSongsPage";
import ListeningStatsPage from "@/pages/app/ListeningStatsPage";
import LocalFilesPage from "@/pages/catalog/LocalFilesPage";
import NotFoundPage from "@/pages/app/NotFound";
import NotificationsPage from "@/pages/app/NotificationsPage";
import PlaylistPage from "@/pages/catalog/PlaylistPage";
import PrivacyPage from "@/pages/legal/PrivacyPage";
import ProfilePage from "@/pages/app/ProfilePage";
import SearchPage from "@/pages/discovery/SearchPage";
import SettingsPage from "@/pages/app/SettingsPage";
import SharedPlaylistPage from "@/pages/catalog/SharedPlaylistPage";
import TermsPage from "@/pages/legal/TermsPage";
import TrackEmbedPage from "@/pages/app/TrackEmbedPage";
import TrackMixPage from "@/pages/catalog/TrackMixPage";
import TrackSharePage from "@/pages/app/TrackSharePage";
import UserPlaylistPage from "@/pages/catalog/UserPlaylistPage";
import AdminPage from "@/pages/app/AdminPage";

type AppPageModule = {
  default: ComponentType;
};

type AppRouteGuard = "auth" | "admin";
export type AppRouteSurface = "shell" | "standalone" | "player";

type AppRouteDefinitionInput = {
  path: string;
  matches: (pathname: string) => boolean;
  component: ComponentType;
  guard?: AppRouteGuard;
  surface?: AppRouteSurface;
};

export type InternalRouteDefinition = AppRouteDefinitionInput & {
  load: () => Promise<AppPageModule>;
  surface: AppRouteSurface;
};

function createInternalRouteDefinition(input: AppRouteDefinitionInput): InternalRouteDefinition {
  return {
    ...input,
    load: () => Promise.resolve({ default: input.component }),
    surface: input.surface ?? "shell",
  };
}

export const internalRouteDefinitions: InternalRouteDefinition[] = [
  createInternalRouteDefinition({
    path: APP_HOME_PATH,
    matches: (pathname) => pathname === APP_HOME_PATH,
    component: HomePage,
  }),
  createInternalRouteDefinition({
    path: "/album/:id",
    matches: (pathname) => pathname.startsWith("/album/"),
    component: AlbumPage,
  }),
  createInternalRouteDefinition({
    path: "/playlist/:id",
    matches: (pathname) => pathname.startsWith("/playlist/"),
    component: PlaylistPage,
  }),
  createInternalRouteDefinition({
    path: "/my-playlist/:id",
    matches: (pathname) => pathname.startsWith("/my-playlist/"),
    component: UserPlaylistPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/shared-playlist/:token",
    matches: (pathname) => pathname.startsWith("/shared-playlist/"),
    component: SharedPlaylistPage,
  }),
  createInternalRouteDefinition({
    path: "/track/:trackId",
    matches: (pathname) => pathname.startsWith("/track/"),
    component: TrackSharePage,
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/embed/track/:trackId",
    matches: (pathname) => pathname.startsWith("/embed/track/"),
    component: TrackEmbedPage,
    surface: "player",
  }),
  createInternalRouteDefinition({
    path: "/embed-player/track/:trackId",
    matches: (pathname) => pathname.startsWith("/embed-player/track/"),
    component: TrackEmbedPage,
    surface: "player",
  }),
  createInternalRouteDefinition({
    path: "/search",
    matches: (pathname) => pathname.startsWith("/search"),
    component: SearchPage,
  }),
  createInternalRouteDefinition({
    path: "/mix/:mixId",
    matches: (pathname) => pathname.startsWith("/mix/"),
    component: TrackMixPage,
  }),
  createInternalRouteDefinition({
    path: "/artist/:id/mix",
    matches: (pathname) => pathname.startsWith("/artist/") && pathname.endsWith("/mix"),
    component: ArtistMixPage,
  }),
  createInternalRouteDefinition({
    path: "/artist/:id",
    matches: (pathname) => pathname.startsWith("/artist/"),
    component: ArtistPage,
  }),
  createInternalRouteDefinition({
    path: "/genre",
    matches: (pathname) => pathname.startsWith("/genre"),
    component: GenrePage,
  }),
  createInternalRouteDefinition({
    path: "/browse/artistgrid/:sheetId",
    matches: (pathname) => pathname.startsWith("/browse/artistgrid/"),
    component: ArtistGridTrackerPage,
  }),
  createInternalRouteDefinition({
    path: "/browse/artistgrid",
    matches: (pathname) => pathname === "/browse/artistgrid",
    component: ArtistGridPage,
  }),
  createInternalRouteDefinition({
    path: "/browse",
    matches: (pathname) => pathname.startsWith("/browse"),
    component: BrowsePage,
  }),
  createInternalRouteDefinition({
    path: "/home-section/:section",
    matches: (pathname) => pathname.startsWith("/home-section/"),
    component: HomeSectionPage,
  }),
  createInternalRouteDefinition({
    path: "/liked",
    matches: (pathname) => pathname.startsWith("/liked"),
    component: LikedSongsPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/local-files",
    matches: (pathname) => pathname.startsWith("/local-files"),
    component: LocalFilesPage,
  }),
  createInternalRouteDefinition({
    path: "/library",
    matches: (pathname) => pathname.startsWith("/library"),
    component: HistoryPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/history",
    matches: (pathname) => pathname.startsWith("/history"),
    component: HistoryPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/auth",
    matches: (pathname) => pathname.startsWith("/auth"),
    component: AuthPage,
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/settings",
    matches: (pathname) => pathname.startsWith("/settings"),
    component: SettingsPage,
  }),
  createInternalRouteDefinition({
    path: "/stats",
    matches: (pathname) => pathname.startsWith("/stats"),
    component: ListeningStatsPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/favorite-artists",
    matches: (pathname) => pathname.startsWith("/favorite-artists"),
    component: FavoriteArtistsPage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/notifications",
    matches: (pathname) => pathname.startsWith("/notifications"),
    component: NotificationsPage,
  }),
  createInternalRouteDefinition({
    path: "/profile",
    matches: (pathname) => pathname.startsWith("/profile"),
    component: ProfilePage,
    guard: "auth",
  }),
  createInternalRouteDefinition({
    path: "/admin",
    matches: (pathname) => pathname.startsWith("/admin"),
    component: AdminPage,
    guard: "admin",
  }),
  createInternalRouteDefinition({
    path: "/legal/privacy",
    matches: (pathname) => pathname === "/legal/privacy",
    component: PrivacyPage,
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/legal/terms",
    matches: (pathname) => pathname === "/legal/terms",
    component: TermsPage,
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "/legal/cookies",
    matches: (pathname) => pathname === "/legal/cookies",
    component: CookiesPage,
    surface: "standalone",
  }),
  createInternalRouteDefinition({
    path: "*",
    matches: () => true,
    component: NotFoundPage,
    surface: "standalone",
  }),
];

export function getInternalRouteDefinition(pathname: string) {
  return internalRouteDefinitions.find((route) => route.matches(pathname)) ?? internalRouteDefinitions[internalRouteDefinitions.length - 1];
}
