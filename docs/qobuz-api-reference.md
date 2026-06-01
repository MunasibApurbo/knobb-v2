# Qobuz API Reference

As of May 9, 2026, Qobuz does not appear to offer a public web reference comparable to:

- `https://tidal-music.github.io/tidal-api-reference/`

This file is an app-focused reference for the Qobuz catalog and playback data that KNOBB can use today.

## Status

- `Official public docs`: not available in the same style as TIDAL.
- `Current app support`: search, album detail, artist discovery, public playlist discovery from search, related discovery, recommendations, genre discovery, and Qobuz-backed playback.
- `Current backend gap`: no confirmed first-class Qobuz playlist track endpoint is wired into this project yet.

## Current Qobuz Surface In This App

These are the Qobuz-facing catalog entry points currently used by KNOBB:

- Search catalog:
  - `GET /api/get-music?q=<query>&offset=<offset>`
- Album detail:
  - `GET /api/get-album?album_id=<id>`
  - `GET /api/get-album?id=<id>`
- Artist detail:
  - `GET /api/get-artist?artist_id=<id>`

These requests are wrapped in:

- [musicCore.ts](/Users/schrodingersmac/Files/Websites/Music/KNOBB%202(latest)/src/lib/api/musicCore.ts)
- [qobuzCatalogApi.ts](/Users/schrodingersmac/Files/Websites/Music/KNOBB%202(latest)/src/lib/api/qobuzCatalogApi.ts)
- [musicApi.ts](/Users/schrodingersmac/Files/Websites/Music/KNOBB%202(latest)/src/lib/api/musicApi.ts)

## Search

### Request

```http
GET /api/get-music?q=meghdol&offset=0
```

### High-level response shape

```json
{
  "data": {
    "albums": {
      "items": []
    },
    "artists": {
      "items": []
    },
    "tracks": {
      "items": []
    },
    "playlists": {
      "items": []
    }
  }
}
```

### Album item fields seen in payloads

```json
{
  "id": "hhvtunrjm8t9a",
  "qobuz_id": 330950164,
  "title": "Golaper Naam",
  "artist": {
    "id": 395087,
    "name": "Meghdol"
  },
  "image": {
    "large": "https://...",
    "small": "https://...",
    "thumbnail": "https://..."
  },
  "released_at": 1742256000,
  "tracks_count": 10
}
```

### Artist item fields seen in payloads

```json
{
  "id": 395087,
  "name": "Meghdol",
  "image": null,
  "picture": null
}
```

Note:

- Qobuz artist artwork can be missing in search payloads.
- KNOBB falls back to album or track art when direct artist art is unavailable.

### Track item fields seen in payloads

```json
{
  "id": 330948972,
  "title": "Golaper Naam",
  "duration": 324,
  "isrc": "....",
  "maximum_bit_depth": 24,
  "maximum_sampling_rate": 96000,
  "performer": {
    "id": 395087,
    "name": "Meghdol"
  },
  "album": {
    "id": "dcv47eq72hgpb",
    "qobuz_id": 330950164,
    "title": "Golaper Naam",
    "image": {
      "large": "https://..."
    }
  }
}
```

### Playlist item fields seen in payloads

```json
{
  "id": 32169186,
  "name": "Qobuz Top 20 - Metal",
  "description": "A curated Qobuz playlist description",
  "tracks_count": 20,
  "duration": 6504,
  "owner": {
    "id": 1752418,
    "name": "Qobuz BR e PT"
  },
  "images300": [
    "https://static.qobuz.com/images/covers/..._300.jpg"
  ],
  "image_rectangle": [
    "https://static.qobuz.com/images/playlists/..._rectangle.jpg"
  ]
}
```

Note:

- Search currently provides public playlist metadata.
- The current Qobuz providers tested by this app return 404 for guessed playlist-detail and playlist-track paths, so KNOBB opens Qobuz playlists with metadata only until a stable playlist-items endpoint is available.

## Album Detail

### Requests

```http
GET /api/get-album?album_id=330950164
GET /api/get-album?id=330950164
```

### Expected use

- Fetch full album metadata.
- Fetch full track list for an album page.
- Hydrate release type and track count when search payloads are too light.

### High-level response shape

```json
{
  "data": {
    "id": "...",
    "qobuz_id": 330950164,
    "title": "Album title",
    "artist": {},
    "image": {},
    "tracks": {
      "items": []
    }
  }
}
```

## Internal App Mapping Rules

### IDs

- Qobuz album search results may include:
  - `id`: slug-like string
  - `qobuz_id`: numeric album id
- KNOBB should prefer:
  - `qobuz_id` for album identity and routing
  - numeric artist ids from `artist.id` or `performer.id`
  - numeric track ids from `track.id`

### Images

- Use full Qobuz image URLs directly when available.
- Common image locations:
  - `image.large`
  - `image.small`
  - `image.thumbnail`
  - nested `album.image.*`
- If artist art is empty, fall back to:
  - top track album cover
  - artist album cover

### Release typing

When Qobuz does not provide a clean release type:

- `1 track` -> `SINGLE`
- `2-6 tracks` -> `EP`
- `7+ tracks` -> `ALBUM`
- If no count exists but cover metadata is present, treat as album-like until richer data is fetched.

## App-Level Qobuz Functions

### Catalog search

- `searchQobuzCatalog(query)`
- `searchQobuzTracks(query, limit)`
- `searchQobuzArtists(query, limit)`
- `searchQobuzAlbums(query, limit)`
- `searchQobuzPlaylists(query, limit)`

### Detail lookup

- `getQobuzTrackInfo(trackId)`
- `getQobuzAlbumWithTracks(albumId)`
- `getQobuzArtistById(artistId)`

### Discovery helpers

- `getQobuzArtistPopularTracks(artistId, limit)`
- `getQobuzArtistAlbums(artistId)`
- `getQobuzRelatedArtists(artistId, limit)`
- `getQobuzSimilarAlbums(albumId, limit)`
- `getQobuzTrackRecommendations(trackId, limit)`

## What Still Needs A Stronger Qobuz Source

These areas are still limited by the current backend surface, not by the frontend mapping:

- Real Qobuz playlists with first-class playlist ids and track lists
- Qobuz user favorites / library sync
- Qobuz editorial browse endpoints comparable to TIDAL browse hubs

## Closest External References

These are the best references found on May 9, 2026 for building a Qobuz-backed app:

- QobuzApiSharp:
  - [https://github.com/DJDoubleD/QobuzApiSharp](https://github.com/DJDoubleD/QobuzApiSharp)
- Mopidy-Qobuz:
  - [https://github.com/vitiko98/mopidy-qobuz](https://github.com/vitiko98/mopidy-qobuz)
- qobuz-dl:
  - [https://github.com/vitiko98/qobuz-dl](https://github.com/vitiko98/qobuz-dl)
- MusicAPI Qobuz pages:
  - [https://musicapi.com/get-user-playlists/qobuz/](https://musicapi.com/get-user-playlists/qobuz/)

## Recommended Next Step

If KNOBB should become truly Qobuz-native beyond search and album detail, the next backend work should be:

1. Add a real Qobuz playlist endpoint.
2. Add a real Qobuz favorites/library endpoint.
3. Add richer Qobuz browse/editorial endpoints.
4. Keep frontend models aligned to Qobuz-native ids instead of inherited TIDAL naming.
