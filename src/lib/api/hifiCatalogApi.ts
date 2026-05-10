import type {
  AlbumResult,
  TidalAlbum,
  TidalArtist,
  TidalTrack,
} from "@/lib/api/musicApiTypes";
import { buildHifiRestUrl } from "@/lib/api/hifiPlaybackSettings";

type HifiSearchArtist = {
  id?: string | number;
  name?: string;
  coverArt?: string;
};

type HifiSearchAlbum = {
  id?: string | number;
  name?: string;
  title?: string;
  artist?: string;
  artistId?: string | number;
  coverArt?: string;
  year?: string | number;
  duration?: string | number;
  songCount?: string | number;
};

type HifiSearchSong = {
  id?: string | number;
  title?: string;
  artist?: string;
  artistId?: string | number;
  album?: string;
  albumId?: string | number;
  duration?: string | number;
  coverArt?: string;
  year?: string | number;
  track?: string | number;
  isrc?: string;
};

type HifiArtistDirectory = {
  id?: string | number;
  name?: string;
  coverArt?: string;
  album?: HifiSearchAlbum[] | HifiSearchAlbum;
};

type HifiAlbumDirectory = {
  id?: string | number;
  name?: string;
  title?: string;
  artist?: string;
  artistId?: string | number;
  coverArt?: string;
  year?: string | number;
  songCount?: string | number;
  duration?: string | number;
  song?: HifiSearchSong[] | HifiSearchSong;
};

type HifiSongEnvelope = {
  song?: HifiSearchSong;
};

type HifiArtistEnvelope = {
  artist?: HifiArtistDirectory;
};

type HifiAlbumEnvelope = {
  album?: HifiAlbumDirectory;
};

type HifiSearchEnvelope = {
  searchResult3?: {
    artist?: HifiSearchArtist[] | HifiSearchArtist;
    album?: HifiSearchAlbum[] | HifiSearchAlbum;
    song?: HifiSearchSong[] | HifiSearchSong;
  };
};

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function toNumberId(value: unknown) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toOptionalNumber(value: unknown) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getReleaseDate(year: unknown) {
  const normalizedYear = String(year ?? "").trim();
  if (!/^\d{4}$/.test(normalizedYear)) return undefined;
  return `${normalizedYear}-01-01`;
}

function buildHifiCoverArtUrl(coverId: string | null | undefined, size = 500) {
  const normalizedCoverId = String(coverId || "").trim();
  if (!normalizedCoverId) return "/placeholder.svg";
  return buildHifiRestUrl("/rest/getCoverArt", { id: normalizedCoverId, size });
}

async function fetchHifiJson(path: string, params: Record<string, string | number | boolean | null | undefined>) {
  const response = await fetch(buildHifiRestUrl(path, params), {
    cache: "no-store",
    method: "GET",
  });

  if (!response.ok) {
    throw new Error(`HiFi request failed with ${response.status}`);
  }

  const json = await response.json() as Record<string, unknown>;
  const payload = json["subsonic-response"];
  if (!isRecord(payload)) {
    throw new Error("Invalid HiFi response payload");
  }

  if (String(payload.status || "").toLowerCase() === "failed") {
    throw new Error("HiFi returned a failed Subsonic response");
  }

  return payload;
}

function mapHifiSongToTidalTrack(song: HifiSearchSong): TidalTrack {
  const artistId = toNumberId(song.artistId);
  const albumId = toNumberId(song.albumId);
  const artistName = String(song.artist || "Unknown Artist");
  const albumTitle = String(song.album || "Unknown Album");
  const coverId = String(song.coverArt || "");

  return {
    id: toNumberId(song.id),
    source: "hifi",
    sourceId: String(song.id ?? ""),
    title: String(song.title || "Unknown Track"),
    duration: toOptionalNumber(song.duration) || 0,
    artist: {
      id: artistId,
      name: artistName,
      picture: null,
    },
    artists: [
      {
        id: artistId,
        name: artistName,
        type: "MAIN",
      },
    ],
    album: {
      id: albumId,
      title: albumTitle,
      cover: buildHifiCoverArtUrl(coverId, 500),
      vibrantColor: null,
      releaseDate: getReleaseDate(song.year),
    },
    version: null,
    popularity: 0,
    explicit: false,
    isrc: song.isrc,
    audioQuality: "LOSSLESS",
    replayGain: 0,
    peak: 0,
    isVideo: false,
  };
}

function mapHifiAlbumToTidalAlbum(album: HifiSearchAlbum): TidalAlbum {
  const artistId = toOptionalNumber(album.artistId);
  const artistName = String(album.artist || "Unknown Artist");

  return {
    id: toNumberId(album.id),
    title: String(album.title || album.name || "Unknown Album"),
    cover: buildHifiCoverArtUrl(album.coverArt, 500),
    vibrantColor: null,
    releaseDate: getReleaseDate(album.year),
    numberOfTracks: toOptionalNumber(album.songCount),
    artist: artistId
      ? {
          id: artistId,
          name: artistName,
        }
      : undefined,
    artists: artistId
      ? [{ id: artistId, name: artistName }]
      : undefined,
  };
}

function mapHifiArtistToTidalArtist(artist: HifiSearchArtist): TidalArtist {
  return {
    id: toNumberId(artist.id),
    name: String(artist.name || "Unknown Artist"),
    picture: buildHifiCoverArtUrl(artist.coverArt, 320),
    popularity: 0,
    url: "",
  };
}

async function getHifiArtistPayload(artistId: number) {
  const payload = await fetchHifiJson("/rest/getArtist", { id: artistId });
  const artist = (payload as HifiArtistEnvelope).artist;
  if (!artist) {
    throw new Error("HiFi artist not found");
  }
  return artist;
}

export async function searchHifiCatalog(query: string) {
  const payload = await fetchHifiJson("/rest/search3", { query });
  const searchResult = (payload as HifiSearchEnvelope).searchResult3;

  return {
    artists: asArray(searchResult?.artist).map((artist) => mapHifiArtistToTidalArtist(artist)),
    albums: asArray(searchResult?.album).map((album) => mapHifiAlbumToTidalAlbum(album)),
    tracks: asArray(searchResult?.song).map((song) => mapHifiSongToTidalTrack(song)),
  };
}

export async function searchHifiTracks(query: string, limit = 25) {
  const result = await searchHifiCatalog(query);
  return result.tracks.slice(0, limit);
}

export async function searchHifiArtists(query: string, limit = 20) {
  const result = await searchHifiCatalog(query);
  return result.artists.slice(0, limit);
}

export async function searchHifiAlbums(query: string, limit = 20) {
  const result = await searchHifiCatalog(query);
  return result.albums.slice(0, limit);
}

export async function getHifiTrackInfo(trackId: number) {
  const payload = await fetchHifiJson("/rest/getSong", { id: trackId });
  const song = (payload as HifiSongEnvelope).song;
  if (!song) {
    throw new Error("HiFi song not found");
  }
  return mapHifiSongToTidalTrack(song);
}

export async function getHifiAlbumWithTracks(albumId: number): Promise<AlbumResult> {
  const payload = await fetchHifiJson("/rest/getAlbum", { id: albumId });
  const album = (payload as HifiAlbumEnvelope).album;
  if (!album) {
    throw new Error("HiFi album not found");
  }

  return {
    album: mapHifiAlbumToTidalAlbum(album),
    tracks: asArray(album.song).map((song) => mapHifiSongToTidalTrack(song)),
  };
}

export async function getHifiArtistById(artistId: number) {
  const artist = await getHifiArtistPayload(artistId);
  return mapHifiArtistToTidalArtist(artist);
}

export async function getHifiArtistAlbums(artistId: number) {
  const artist = await getHifiArtistPayload(artistId);
  return asArray(artist.album).map((album) => mapHifiAlbumToTidalAlbum(album));
}

export async function getHifiArtistPopularTracks(artistId: number, limit = 20) {
  const albums = await getHifiArtistAlbums(artistId);
  const albumIds = albums.map((album) => album.id).filter((id) => id > 0).slice(0, 4);
  const albumResults = await Promise.all(
    albumIds.map(async (albumId) => getHifiAlbumWithTracks(albumId).catch(() => ({ album: null, tracks: [] as TidalTrack[] }))),
  );

  const seenTrackIds = new Set<number>();
  const tracks: TidalTrack[] = [];

  for (const result of albumResults) {
    for (const track of result.tracks) {
      if (seenTrackIds.has(track.id)) continue;
      seenTrackIds.add(track.id);
      tracks.push(track);
    }
  }

  return tracks.slice(0, limit);
}
