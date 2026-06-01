import { useEffect } from "react";
import { readStartupPerformanceBudget } from "@/lib/utils/performanceProfile";
import { preloadHrefRoute } from "@/lib/navigation/routePreload";
import { preloadArtistData } from "@/hooks/data/useArtistPageData";
import { preloadAlbum } from "@/lib/track/trackContextPreload";

function getPreloadAnchor(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return null;
  }

  const anchor = target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) {
    return null;
  }

  if (anchor.target === "_blank" || anchor.hasAttribute("download")) {
    return null;
  }

  return anchor;
}

export function NavigationIntentPreloader() {
  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const startupBudget = readStartupPerformanceBudget();
    const hoverPreloadedAnchors = new WeakSet<HTMLAnchorElement>();

    const handleIntent = (event: Event) => {
      const anchor = getPreloadAnchor(event.target);
      if (!anchor) {
        return;
      }

      if (event.type === "mouseover") {
        if (!startupBudget.canPreloadLikelyRoutes || hoverPreloadedAnchors.has(anchor)) {
          return;
        }

        hoverPreloadedAnchors.add(anchor);
      }

      const href = anchor.getAttribute("href");
      if (!href) {
        return;
      }

      void preloadHrefRoute(href);

      // Data prefetching on intent!
      try {
        const urlObj = new URL(href, window.location.origin);
        const path = urlObj.pathname;
        const searchParams = urlObj.searchParams;

        if (path.startsWith("/artist/")) {
          const artistId = path.split("/")[2];
          const name = searchParams.get("name") || "";
          if (artistId && name) {
            void preloadArtistData(name, artistId);
          }
        } else if (path.startsWith("/album/")) {
          const albumId = path.split("/")[2];
          const title = searchParams.get("title") || "";
          const artist = searchParams.get("artist") || "";
          if (albumId && title) {
            void preloadAlbum({
              id: albumId,
              title,
              artist,
              coverUrl: "",
              source: albumId.startsWith("qobuz-") ? "qobuz" : (albumId.startsWith("ytm-") ? "youtube-music" : "tidal"),
            }, path);
          }
        }
      } catch (e) {
        // Safe fallback
      }
    };

    document.addEventListener("focusin", handleIntent, { capture: true });
    if (startupBudget.canPreloadLikelyRoutes) {
      document.addEventListener("mouseover", handleIntent, { capture: true, passive: true });
    }
    document.addEventListener("pointerdown", handleIntent, { capture: true, passive: true });

    return () => {
      document.removeEventListener("focusin", handleIntent, true);
      if (startupBudget.canPreloadLikelyRoutes) {
        document.removeEventListener("mouseover", handleIntent, true);
      }
      document.removeEventListener("pointerdown", handleIntent, true);
    };
  }, []);

  return null;
}
