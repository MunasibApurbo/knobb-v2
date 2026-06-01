import { APICache } from "@/lib/api/musicCoreCache";
import { InstanceStore } from "@/lib/api/musicCoreInstances";
import {
  API_INSTANCE_POOL,
  buildInstanceUrl,
  delay,
  EndpointLatencySnapshot,
  FetchWithRetryOptions,
  getPercentile,
  InstanceDescriptor,
  InstanceType,
  LATENCY_SAMPLE_SIZE,
  SourceAlbum,
  SourceArtist,
  SourceArtistPage,
  SourcePlaylist,
  SourceTrack,
  SourceTrackLookup,
  STREAMING_INSTANCE_POOL,
} from "@/lib/api/musicCoreShared";
import {
  getArtist as loadArtistPage,
  getArtistBiography as loadArtistBiography,
  getArtistMetadata as loadArtistMetadata,
  getArtistTopTracks as loadArtistTopTracks,
  getSimilarArtists as loadSimilarArtists,
  type ArtistPageOptions,
} from "@/lib/api/musicCoreArtists";
import {
  getAlbum as loadAlbum,
  getPlaylist as loadPlaylist,
  getSimilarAlbums as loadSimilarAlbums,
} from "@/lib/api/musicCoreCollections";
import {
  searchAlbums as loadAlbumSearch,
  searchArtists as loadArtistSearch,
  searchPlaylists as loadPlaylistSearch,
  searchTracks as loadTrackSearch,
  searchVideos as loadVideoSearch,
} from "@/lib/api/musicCoreSearch";
import {
  getStreamUrl as resolveStreamUrl,
  getTrack as loadTrackLookup,
  getTrackMetadata as loadTrackMetadata,
  getTrackRecommendations as loadTrackRecommendations,
  getVideo as loadVideo,
  getVideoStreamUrl as resolveVideoStreamUrl,
} from "@/lib/api/musicCoreTracks";

export type {
  EndpointLatencySnapshot,
  SourceAlbum,
  SourceArtist,
  SourceArtistPage,
  SourcePlaylist,
  SourceTrack,
  SourceTrackLookup,
};

export type QobuzTrackStream = {
  url: string;
  quality: "HIGH" | "LOSSLESS" | "MAX" | null;
  audioQualityLabel: string | null;
  availableAudioQualityLabels: string[];
};

export {
  API_INSTANCE_POOL,
  STREAMING_INSTANCE_POOL,
};

const INSTANCE_REQUEST_TIMEOUT_MS: Record<InstanceType, number> = {
  api: 2800,
  streaming: 2400,
  qobuz: 5000,
};

const INITIAL_INSTANCE_BATCH_SIZE: Record<InstanceType, number> = {
  api: 3,
  streaming: 4,
  qobuz: 1,
};

const FOLLOW_UP_INSTANCE_BATCH_SIZE: Record<InstanceType, number> = {
  api: 1,
  streaming: 2,
  qobuz: 1,
};

function shouldUseMusicCoreProxy(type: InstanceType) {
  return typeof window !== "undefined" && (type === "streaming" || type === "qobuz");
}

function buildMusicCoreProxyRequestUrl(targetUrl: string) {
  const params = new URLSearchParams({ url: targetUrl });
  return `/api/music-core?${params.toString()}`;
}

function buildMusicCoreRequestUrls(targetUrl: string, type: InstanceType) {
  if (!shouldUseMusicCoreProxy(type)) {
    return [targetUrl];
  }

  return [targetUrl, buildMusicCoreProxyRequestUrl(targetUrl)];
}

class MusicCoreClient {
  private readonly cache = new APICache({ maxSize: 240, ttl: 1000 * 60 * 30 });
  private readonly instanceStore = new InstanceStore();
  private readonly streamCache = new Map<string, string>();
  private readonly latencySamples = new Map<string, number[]>();
  private readonly jsonResponseCache = new Map<string, { data: unknown; timestamp: number }>();
  private readonly inFlightJsonRequests = new Map<string, Promise<unknown>>();

  constructor() {
    if (typeof window !== "undefined") {
      window.setInterval(() => {
        this.cache.clearExpired();
        this.pruneStreamCache();
      }, 1000 * 60 * 5);
    }
  }

  getLatencySnapshot(): EndpointLatencySnapshot[] {
    return Array.from(this.latencySamples.entries())
      .map(([endpoint, samples]) => ({
        endpoint,
        sampleCount: samples.length,
        p95Ms: Math.round(getPercentile(samples, 95)),
        avgMs: Math.round(
          samples.reduce((sum, item) => sum + item, 0) / Math.max(samples.length, 1),
        ),
      }))
      .sort((a, b) => b.p95Ms - a.p95Ms);
  }

  clearCaches() {
    this.streamCache.clear();
    this.jsonResponseCache.clear();
    this.inFlightJsonRequests.clear();
    void this.cache.clear();
    void this.instanceStore.clearCache();
  }

  invalidateTrackStream(trackId: number) {
    const prefix = `${trackId}:`;
    for (const key of Array.from(this.streamCache.keys())) {
      if (key.startsWith(prefix) || key.startsWith(`qobuz:${prefix}`) || key === `video:${trackId}`) {
        this.streamCache.delete(key);
      }
    }
  }

  async requestJson(relativePath: string, options: FetchWithRetryOptions = {}) {
    const requestKey = JSON.stringify([
      options.type || "api",
      options.minVersion || null,
      relativePath,
    ]);
    const now = Date.now();
    const freshTtlMs = 1000 * 30;
    const staleTtlMs = 1000 * 60 * 5;
    const cached = this.jsonResponseCache.get(requestKey);
    const clonePayload = <T,>(value: T): T => {
      if (typeof structuredClone === "function") {
        return structuredClone(value);
      }
      return JSON.parse(JSON.stringify(value)) as T;
    };

    if (cached && now - cached.timestamp < freshTtlMs) {
      return clonePayload(cached.data);
    }

    const performRequest = async () => {
      try {
        const response = await this.fetchWithRetry(relativePath, options);
        const data = await response.json();
        this.jsonResponseCache.set(requestKey, { data, timestamp: Date.now() });
        return data;
      } catch (error) {
        if (cached && now - cached.timestamp < staleTtlMs) {
          return cached.data;
        }
        throw error;
      } finally {
        this.inFlightJsonRequests.delete(requestKey);
      }
    };

    if (cached && now - cached.timestamp < staleTtlMs && !this.inFlightJsonRequests.has(requestKey)) {
      const backgroundRefresh = performRequest().catch(() => undefined);
      this.inFlightJsonRequests.set(requestKey, backgroundRefresh);
      return clonePayload(cached.data);
    }

    const inFlight = this.inFlightJsonRequests.get(requestKey);
    if (inFlight) {
      return inFlight.then((value) => clonePayload(value));
    }

    const requestPromise = performRequest();

    this.inFlightJsonRequests.set(requestKey, requestPromise);
    return requestPromise.then((value) => clonePayload(value));
  }

  async searchTracks(query: string, limit = 25) {
    return loadTrackSearch(
      {
        cache: this.cache,
        requestJson: (relativePath) => this.requestJson(relativePath),
      },
      query,
      limit,
    );
  }

  async searchVideos(query: string, limit = 20) {
    return loadVideoSearch(
      {
        cache: this.cache,
        requestJson: (relativePath) => this.requestJson(relativePath),
      },
      query,
      limit,
    );
  }

  async searchArtists(query: string, limit = 20) {
    return loadArtistSearch(
      {
        cache: this.cache,
        requestJson: (relativePath) => this.requestJson(relativePath),
      },
      query,
      limit,
    );
  }

  async searchAlbums(query: string, limit = 20) {
    return loadAlbumSearch(
      {
        cache: this.cache,
        requestJson: (relativePath) => this.requestJson(relativePath),
      },
      query,
      limit,
    );
  }

  async searchPlaylists(query: string, limit = 20) {
    return loadPlaylistSearch(
      {
        cache: this.cache,
        requestJson: (relativePath) => this.requestJson(relativePath),
      },
      query,
      limit,
    );
  }

  async getArtistMetadata(artistId: number) {
    return loadArtistMetadata(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        searchAlbums: (query, limit) => this.searchAlbums(query, limit),
        searchVideos: (query, limit) => this.searchVideos(query, limit),
        getArtist: (id, options) => this.getArtist(id, options),
        getArtistTopTracks: (id, limit) => this.getArtistTopTracks(id, limit),
      },
      artistId,
    );
  }

  async getArtistTopTracks(artistId: number, limit = 20) {
    return loadArtistTopTracks(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        searchAlbums: (query, pageLimit) => this.searchAlbums(query, pageLimit),
        searchVideos: (query, pageLimit) => this.searchVideos(query, pageLimit),
        getArtist: (id, options) => this.getArtist(id, options),
        getArtistTopTracks: (id, pageLimit) => this.getArtistTopTracks(id, pageLimit),
      },
      artistId,
      limit,
    );
  }

  async getArtist(artistId: number, options: ArtistPageOptions = {}) {
    return loadArtistPage(
      {
        cache: this.cache,
        requestJson: (relativePath, requestOptions) =>
          this.requestJson(relativePath, requestOptions),
        searchAlbums: (query, limit) => this.searchAlbums(query, limit),
        searchVideos: (query, limit) => this.searchVideos(query, limit),
        getArtist: (id, artistOptions) => this.getArtist(id, artistOptions),
        getArtistTopTracks: (id, limit) => this.getArtistTopTracks(id, limit),
      },
      artistId,
      options,
    );
  }

  async getAlbum(albumId: number) {
    return loadAlbum(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
      },
      albumId,
    );
  }

  async getPlaylist(playlistId: string) {
    return loadPlaylist(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
      },
      playlistId,
    );
  }

  async getSimilarArtists(artistId: number) {
    return loadSimilarArtists(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        searchAlbums: (query, limit) => this.searchAlbums(query, limit),
        searchVideos: (query, limit) => this.searchVideos(query, limit),
        getArtist: (id, options) => this.getArtist(id, options),
        getArtistTopTracks: (id, limit) => this.getArtistTopTracks(id, limit),
      },
      artistId,
    );
  }

  async getArtistBiography(artistId: number) {
    return loadArtistBiography(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        searchAlbums: (query, limit) => this.searchAlbums(query, limit),
        searchVideos: (query, limit) => this.searchVideos(query, limit),
        getArtist: (id, options) => this.getArtist(id, options),
        getArtistTopTracks: (id, limit) => this.getArtistTopTracks(id, limit),
      },
      artistId,
    );
  }

  async getSimilarAlbums(albumId: number) {
    return loadSimilarAlbums(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
      },
      albumId,
    );
  }

  async getTrackMetadata(trackId: number) {
    return loadTrackMetadata(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, quality) => this.getTrack(id, quality),
      },
      trackId,
    );
  }

  async getTrackRecommendations(trackId: number) {
    return loadTrackRecommendations(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, quality) => this.getTrack(id, quality),
      },
      trackId,
    );
  }

  async getTrack(trackId: number, quality = "HI_RES_LOSSLESS") {
    return loadTrackLookup(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, nextQuality) => this.getTrack(id, nextQuality),
      },
      trackId,
      quality,
    );
  }

  async getStreamUrl(trackId: number, quality = "HI_RES_LOSSLESS") {
    return resolveStreamUrl(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, nextQuality) => this.getTrack(id, nextQuality),
      },
      trackId,
      quality,
    );
  }

  async getQobuzTrackStreamUrl(trackId: number, quality = "HI_RES_LOSSLESS") {
    const qobuzStream = await this.getQobuzTrackStream(trackId, quality);
    return qobuzStream?.url || null;
  }

  async searchQobuzCatalog(query: string, offset = 0) {
    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      throw new Error("No Qobuz instances configured");
    }

    const searchParams = new URLSearchParams({
      q: query,
      offset: String(Math.max(0, offset)),
    });

    let lastError: unknown = null;
    for (const instance of instances) {
      try {
        return await this.requestQobuzJson(instance, `/api/get-music?${searchParams.toString()}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Qobuz catalog search failed");
  }

  async getQobuzAlbumDetails(albumId: number | string) {
    const normalizedAlbumId = String(albumId || "").trim();
    if (!normalizedAlbumId) {
      throw new Error("Qobuz album id is required");
    }

    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      throw new Error("No Qobuz instances configured");
    }

    const params = new URLSearchParams({ album_id: normalizedAlbumId });
    let lastError: unknown = null;
    for (const instance of instances) {
      try {
        return await this.requestQobuzJson(instance, `/api/get-album?${params.toString()}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Qobuz album lookup failed");
  }

  async getQobuzArtistDetails(artistId: number | string) {
    const normalizedArtistId = String(artistId || "").trim();
    if (!normalizedArtistId) {
      throw new Error("Qobuz artist id is required");
    }

    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      throw new Error("No Qobuz instances configured");
    }

    const params = new URLSearchParams({ artist_id: normalizedArtistId });
    let lastError: unknown = null;
    for (const instance of instances) {
      try {
        return await this.requestQobuzJson(instance, `/api/get-artist?${params.toString()}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Qobuz artist lookup failed");
  }

  async getQobuzPlaylistDetails(playlistId: number | string) {
    const normalizedPlaylistId = String(playlistId || "").trim();
    if (!normalizedPlaylistId) {
      throw new Error("Qobuz playlist id is required");
    }

    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      throw new Error("No Qobuz instances configured");
    }

    const params = new URLSearchParams({ playlist_id: normalizedPlaylistId });
    let lastError: unknown = null;
    for (const instance of instances) {
      try {
        return await this.requestQobuzJson(instance, `/api/get-playlist?${params.toString()}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Qobuz playlist lookup failed");
  }

  async getQobuzPlaylistTracks(playlistId: number | string) {
    const normalizedPlaylistId = String(playlistId || "").trim();
    if (!normalizedPlaylistId) {
      throw new Error("Qobuz playlist id is required");
    }

    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      throw new Error("No Qobuz instances configured");
    }

    const params = new URLSearchParams({ playlist_id: normalizedPlaylistId });
    let lastError: unknown = null;
    for (const instance of instances) {
      try {
        return await this.requestQobuzJson(instance, `/api/get-playlist-tracks?${params.toString()}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Qobuz playlist tracks lookup failed");
  }

  async getQobuzTrackStream(trackId: number, quality = "HI_RES_LOSSLESS"): Promise<QobuzTrackStream | null> {
    const cacheKey = `qobuz:${trackId}:${quality}`;
    if (this.streamCache.has(cacheKey)) {
      const cachedUrl = this.streamCache.get(cacheKey) || null;
      return cachedUrl
        ? {
            url: cachedUrl,
            quality: null,
            audioQualityLabel: null,
            availableAudioQualityLabels: [],
          }
        : null;
    }

    const track = await this.getTrackMetadata(trackId).catch(() => null);
    const isrc = typeof track?.isrc === "string" ? track.isrc.trim() : "";
    if (!isrc) {
      return null;
    }

    const qobuzResult = await this.resolveQobuzStreamByIsrc(isrc, quality);
    if (!qobuzResult?.url) {
      return null;
    }

    this.streamCache.set(cacheKey, qobuzResult.url);
    return qobuzResult;
  }

  async getQobuzTrackStreamById(trackId: number | string, quality = "HI_RES_LOSSLESS"): Promise<QobuzTrackStream | null> {
    const normalizedTrackId = String(trackId || "").trim();
    if (!normalizedTrackId) {
      return null;
    }

    const cacheKey = `qobuz-direct:${normalizedTrackId}:${quality}`;
    if (this.streamCache.has(cacheKey)) {
      const cachedUrl = this.streamCache.get(cacheKey) || null;
      return cachedUrl
        ? {
            url: cachedUrl,
            quality: null,
            audioQualityLabel: null,
            availableAudioQualityLabels: [],
          }
        : null;
    }

    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      return null;
    }

    const downloadParams = new URLSearchParams({
      track_id: normalizedTrackId,
      quality: mapQobuzQuality(quality),
    });

    for (const instance of instances) {
      try {
        const streamJson = await this.requestQobuzJson(instance, `/api/download-music?${downloadParams.toString()}`);
        const qobuzStream = getQobuzStreamFromDownloadPayload(streamJson);
        if (qobuzStream?.url) {
          this.streamCache.set(cacheKey, qobuzStream.url);
          return qobuzStream;
        }
      } catch {
        continue;
      }
    }

    return null;
  }

  async getVideo(videoId: number) {
    return loadVideo(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, quality) => this.getTrack(id, quality),
      },
      videoId,
    );
  }

  async getVideoStreamUrl(videoId: number) {
    return resolveVideoStreamUrl(
      {
        cache: this.cache,
        requestJson: (relativePath, options) => this.requestJson(relativePath, options),
        streamCache: this.streamCache,
        getTrack: (id, quality) => this.getTrack(id, quality),
        getVideo: (id) => this.getVideo(id),
      },
      videoId,
    );
  }

  private async attemptInstanceRequest(
    instance: InstanceDescriptor,
    relativePath: string,
    type: InstanceType,
    signal?: AbortSignal,
  ) {
    const targetUrl = buildInstanceUrl(instance.url, relativePath);
    const requestUrls = buildMusicCoreRequestUrls(targetUrl, type);
    const startedAt = performance.now();
    const timeoutMs = INSTANCE_REQUEST_TIMEOUT_MS[type];
    const errors: string[] = [];

    for (const requestUrl of requestUrls) {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      let timedOut = false;
      let detachAbortListener: (() => void) | null = null;

      if (controller && signal) {
        if (signal.aborted) {
          controller.abort(signal.reason);
        } else {
          const abortFromParent = () => controller.abort(signal.reason);
          signal.addEventListener("abort", abortFromParent, { once: true });
          detachAbortListener = () => signal.removeEventListener("abort", abortFromParent);
        }
      }

      const timeoutId = controller
        ? globalThis.setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;

      let response: Response;

      try {
        response = await fetch(requestUrl, {
          signal: controller?.signal ?? signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw error;
        }
        errors.push(timedOut ? `timed out after ${timeoutMs}ms` : error instanceof Error ? error.message : String(error));
        continue;
      } finally {
        if (timeoutId !== null) {
          globalThis.clearTimeout(timeoutId);
        }
        detachAbortListener?.();
      }

      if (response.status === 401) {
        const cloned = response.clone();
        try {
          const payload = await cloned.json();
          if (payload?.subStatus === 11002) {
            throw new Error(`${instance.url} authentication failed`);
          }
        } catch {
          // Ignore malformed auth payloads.
        }
      }

      if (!response.ok) {
        errors.push(`responded with ${response.status}`);
        continue;
      }

      this.recordLatency(relativePath, performance.now() - startedAt);
      this.instanceStore.recordWinner(type, instance.url);
      return response;
    }

    throw new Error(`${instance.url} failed: ${errors.join(" / ") || "request failed"}`);
  }

  private async requestQobuzJson(instance: InstanceDescriptor, relativePath: string) {
    const response = await this.attemptInstanceRequest(instance, relativePath, "qobuz");
    return response.json();
  }

  private async resolveQobuzStreamByIsrc(isrc: string, quality: string) {
    const instances = await this.instanceStore.getInstances("qobuz");
    if (instances.length === 0) {
      return null;
    }

    for (const instance of instances) {
      try {
        const searchParams = new URLSearchParams({
          q: isrc,
          offset: "0",
        });
        const searchJson = await this.requestQobuzJson(instance, `/api/get-music?${searchParams.toString()}`);
        const tracks = getQobuzSearchTracks(searchJson);
        const match =
          tracks.find((track) => String(track?.isrc || "").toLowerCase() === isrc.toLowerCase()) ||
          tracks[0];
        const qobuzTrackId = match?.id;
        if (!qobuzTrackId) {
          continue;
        }

        const downloadParams = new URLSearchParams({
          track_id: String(qobuzTrackId),
          quality: mapQobuzQuality(quality),
        });
        const streamJson = await this.requestQobuzJson(instance, `/api/download-music?${downloadParams.toString()}`);
        const qobuzStream = getQobuzStreamFromDownloadPayload(streamJson);
        if (qobuzStream?.url) return qobuzStream;
      } catch {
        continue;
      }
    }

    return null;
  }

  private async fetchWithRetry(relativePath: string, options: FetchWithRetryOptions = {}) {
    const type = options.type || "api";
    let instances = await this.instanceStore.getInstances(type);
    if (instances.length === 0) {
      throw new Error(`No API instances configured for type: ${type}`);
    }

    if (options.minVersion) {
      instances = instances.filter((instance) => {
        if (!instance.version) return false;
        return (
          Number.parseFloat(instance.version) >=
          Number.parseFloat(options.minVersion as string)
        );
      });
      if (instances.length === 0) {
        throw new Error(
          `No instances available for ${type} with minVersion ${options.minVersion}`,
        );
      }
    }

    const errors: string[] = [];
    const topTier = instances.slice(0, Math.min(INITIAL_INSTANCE_BATCH_SIZE[type], instances.length));
    const remaining = instances.slice(topTier.length);
    const followUpBatchSize = FOLLOW_UP_INSTANCE_BATCH_SIZE[type];

    const attempt = async (instance: InstanceDescriptor) => {
      try {
        return await this.attemptInstanceRequest(instance, relativePath, type, options.signal);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw error;
        }
        errors.push(error instanceof Error ? error.message : String(error));
        throw error;
      }
    };

    if (topTier.length === 1) {
      try {
        return await attempt(topTier[0]);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw error;
        }
      }
    } else if (topTier.length > 1) {
      try {
        return await Promise.any(topTier.map((instance) => attempt(instance)));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw error;
        }
      }
    }

    for (let index = 0; index < remaining.length; index += followUpBatchSize) {
      const batch = remaining.slice(index, index + followUpBatchSize);
      try {
        if (batch.length === 1) {
          return await attempt(batch[0]);
        }

        return await Promise.any(batch.map((instance) => attempt(instance)));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw error;
        }
        if (index + followUpBatchSize < remaining.length) {
          await delay(120);
        }
      }
    }

    throw new Error(
      errors.length > 0
        ? `All instances failed for ${relativePath}: ${errors.join(" | ")}`
        : `All instances failed for ${relativePath}`,
    );
  }

  private pruneStreamCache() {
    if (this.streamCache.size <= 50) return;
    const overflow = this.streamCache.size - 50;
    const keys = Array.from(this.streamCache.keys()).slice(0, overflow);
    keys.forEach((key) => this.streamCache.delete(key));

    if (this.jsonResponseCache.size > 120) {
      const oldestKeys = Array.from(this.jsonResponseCache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp)
        .slice(0, this.jsonResponseCache.size - 120)
        .map(([key]) => key);

      oldestKeys.forEach((key) => this.jsonResponseCache.delete(key));
    }
  }

  private recordLatency(relativePath: string, durationMs: number) {
    const endpoint =
      relativePath.replace(/\?.*$/, "").replace(/^\/+|\/+$/g, "") || "root";
    const existing = this.latencySamples.get(endpoint) || [];
    existing.push(durationMs);
    if (existing.length > LATENCY_SAMPLE_SIZE) {
      existing.shift();
    }
    this.latencySamples.set(endpoint, existing);
  }
}

function getQobuzStreamFromDownloadPayload(payload: unknown): QobuzTrackStream | null {
  const url = getQobuzDownloadUrl(payload);
  if (!url) return null;

  const bitDepth = getQobuzDownloadNumericMetadata(payload, [
    "bit_depth",
    "bitDepth",
    "maximum_bit_depth",
    "maximumBitDepth",
  ]);
  const rawSampleRate = getQobuzDownloadNumericMetadata(payload, [
    "sampling_rate",
    "samplingRate",
    "maximum_sampling_rate",
    "maximumSamplingRate",
  ]);
  const sampleRateKhz = rawSampleRate && rawSampleRate > 1000
    ? Math.round((rawSampleRate / 1000) * 10) / 10
    : rawSampleRate;
  const audioQualityLabel = formatQobuzAudioQualityLabel(bitDepth, sampleRateKhz);
  const resolvedQuality = deriveQobuzResolvedQuality(bitDepth);

  return {
    url,
    quality: audioQualityLabel ? resolvedQuality : null,
    audioQualityLabel,
    availableAudioQualityLabels: audioQualityLabel ? [audioQualityLabel] : [],
  };
}

export const musicCore = new MusicCoreClient();

function mapQobuzQuality(quality: string) {
  switch (String(quality || "").trim().toUpperCase()) {
    case "HI_RES_LOSSLESS":
    case "MAX":
    case "MASTER":
      return "27";
    case "HI_RES":
      return "7";
    case "LOSSLESS":
      return "6";
    case "MEDIUM":
    case "HIGH":
      return "5";
    default:
      return "6";
  }
}

function getQobuzSearchTracks(payload: unknown): Array<{ id?: string | number; isrc?: string }> {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const data = "data" in payload ? (payload as { data?: unknown }).data : payload;
  if (!data || typeof data !== "object") {
    return [];
  }

  const tracks = (data as { tracks?: unknown }).tracks;
  if (!tracks || typeof tracks !== "object") {
    return [];
  }

  const items = (tracks as { items?: unknown }).items;
  return Array.isArray(items) ? items as Array<{ id?: string | number; isrc?: string }> : [];
}

function getQobuzDownloadUrl(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const success = "success" in payload ? (payload as { success?: unknown }).success : true;
  const data = "data" in payload ? (payload as { data?: unknown }).data : payload;
  if (success === false || !data || typeof data !== "object") {
    return null;
  }

  const url = (data as { url?: unknown }).url;
  return typeof url === "string" && url.trim() ? url.trim() : null;
}

function getQobuzDownloadMetadataValue(payload: unknown, keys: string[]) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const data = "data" in payload ? (payload as { data?: unknown }).data : payload;
  if (!data || typeof data !== "object") {
    return null;
  }

  for (const key of keys) {
    const value = (data as Record<string, unknown>)[key];
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return null;
}

function getQobuzDownloadNumericMetadata(payload: unknown, keys: string[]) {
  const value = getQobuzDownloadMetadataValue(payload, keys);
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatQobuzAudioQualityLabel(bitDepth: number | null, sampleRateKhz: number | null) {
  if (!bitDepth && !sampleRateKhz) {
    return null;
  }

  if (bitDepth && sampleRateKhz) {
    return `FLAC ${bitDepth}-bit / ${sampleRateKhz} kHz`;
  }

  if (bitDepth) {
    return `FLAC ${bitDepth}-bit`;
  }

  return `FLAC ${sampleRateKhz} kHz`;
}

function deriveQobuzResolvedQuality(bitDepth: number | null) {
  if (bitDepth && bitDepth >= 24) {
    return "MAX" as const;
  }

  if (bitDepth && bitDepth >= 16) {
    return "LOSSLESS" as const;
  }

  return "HIGH" as const;
}
