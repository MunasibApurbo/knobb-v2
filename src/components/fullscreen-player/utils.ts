import type { Track } from "@/types/music";

export function isHslColorToken(value: string | null | undefined): value is string {
  return /^-?\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%$/i.test(String(value ?? "").trim());
}

export function isHexColor(value: string | null | undefined): value is string {
  return /^#[0-9a-f]{6}$/i.test(String(value ?? "").trim());
}

export function hexToRgbaString(value: string, alpha: number) {
  const normalized = value.trim().replace("#", "");
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const fullscreenArtworkOverlayColorCache = new Map<string, string>();

export function getInitialArtworkOverlayColor(track: Track | null, artworkUrl: string) {
  const cachedColor = fullscreenArtworkOverlayColorCache.get(artworkUrl);
  if (cachedColor) {
    return cachedColor;
  }

  return track && isHslColorToken(track.canvasColor) ? track.canvasColor : null;
}

export function setCachedArtworkOverlayColor(artworkUrl: string, color: string) {
  fullscreenArtworkOverlayColorCache.set(artworkUrl, color);
}

export function getCachedArtworkOverlayColor(artworkUrl: string) {
  return fullscreenArtworkOverlayColorCache.get(artworkUrl);
}

export function hasYoutubeEmbedSource(track: Pick<Track, "source" | "sourceId"> | null | undefined) {
  return (
    track?.source === "youtube-music"
    && typeof track.sourceId === "string"
    && track.sourceId.trim().length > 0
  );
}
