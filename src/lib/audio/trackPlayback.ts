import type { Track } from "@/types/music";

export type PlayableTrackCandidate = Pick<
  Track,
  "id" | "isUnavailable" | "isVideo" | "source" | "sourceId" | "tidalId"
>;

function hasResolvableTidalIdentity(track: PlayableTrackCandidate) {
  if (typeof track.tidalId === "number" && Number.isFinite(track.tidalId)) return true;

  const source = String(track.source || "").trim();
  const canUseTidalPlayback =
    source === "" || source === "tidal" || (source !== "youtube-music" && source !== "local");

  if (canUseTidalPlayback && typeof track.sourceId === "string" && /^\d+$/.test(track.sourceId.trim())) {
    return true;
  }

  const rawId = String(track.id || "").trim();
  return /^tidal-\d+(?:-\d+)?$/i.test(rawId) || (canUseTidalPlayback && /^\d+$/.test(rawId));
}

export function getTrackPlaybackIssue(track: PlayableTrackCandidate | null | undefined) {
  if (!track) return "unavailable";
  if (track.isUnavailable === true && !hasResolvableTidalIdentity(track)) return "unavailable";
  return null;
}

export function isTrackPlayable(track: PlayableTrackCandidate | null | undefined) {
  return getTrackPlaybackIssue(track) === null;
}

export function filterPlayableTracks<T extends PlayableTrackCandidate>(tracks: T[]) {
  return tracks.filter((track) => isTrackPlayable(track));
}
