const ALLOWED_MUSIC_CORE_ORIGINS = [
  "https://hifi.geeked.wtf",
  "https://eu-central.monochrome.tf",
  "https://us-west.monochrome.tf",
  "https://api.monochrome.tf",
  "https://monochrome-api.samidy.com",
  "https://maus.qqdl.site",
  "https://vogel.qqdl.site",
  "https://katze.qqdl.site",
  "https://hund.qqdl.site",
  "https://wolf.qqdl.site",
  "https://tidal.kinoplus.online",
  "https://qdl-api.monochrome.tf",
  "https://qobuz.kennyy.com.br",
  "https://mono.scavengerfurs.net",
];

const DEFAULT_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  Vary: "Origin",
};

const ALLOWED_ORIGINS = new Set(ALLOWED_MUSIC_CORE_ORIGINS.map((url) => new URL(url).origin));
const ALLOWED_PATH_PATTERN = /^\/(?:(?:track|trackManifests|video|info|recommendations|album|playlist|artist|search|cover|lyrics|mix|similar)\/?|api\/(?:get-music|get-album|get-artist|get-playlist|get-playlist-tracks|download-music))$/;

function isAllowedMusicCoreTarget(target) {
  if (!(target instanceof URL)) return false;
  if (target.protocol !== "https:") return false;
  if (!ALLOWED_ORIGINS.has(target.origin)) return false;
  if (!ALLOWED_PATH_PATTERN.test(target.pathname)) return false;
  return true;
}

function resolveMusicCoreProxyTarget(urlValue) {
  if (typeof urlValue !== "string" || !urlValue.trim()) {
    return null;
  }

  try {
    const target = new URL(urlValue);
    if (!isAllowedMusicCoreTarget(target)) {
      return null;
    }
    return target;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(target, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(target, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function buildMusicCoreProxyResponse(method, queryStringParameters = {}) {
  if (method === "OPTIONS") {
    return {
      statusCode: 200,
      headers: DEFAULT_HEADERS,
      body: "ok",
    };
  }

  if (method !== "GET") {
    return {
      statusCode: 405,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  const target = resolveMusicCoreProxyTarget(queryStringParameters.url);
  if (!target) {
    return {
      statusCode: 400,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: "Invalid music core target" }),
    };
  }

  try {
    const upstream = await fetchWithTimeout(target.toString());
    const body = Buffer.from(await upstream.arrayBuffer()).toString("utf8");

    return {
      statusCode: upstream.status,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "Cache-Control": upstream.ok ? "public, max-age=15" : "no-store",
      },
      body,
    };
  } catch (error) {
    console.error("music-core-proxy error", error);
    return {
      statusCode: 502,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: "Failed to load upstream music core data" }),
    };
  }
}

export async function proxyMusicCoreHttpRequest(req, res) {
  const requestUrl = new URL(req.url || "/api/music-core", "http://localhost");
  const response = await buildMusicCoreProxyResponse(req.method || "GET", Object.fromEntries(requestUrl.searchParams.entries()));

  res.statusCode = response.statusCode;
  for (const [key, value] of Object.entries(response.headers)) {
    res.setHeader(key, value);
  }
  res.end(response.body);
}

export async function proxyMusicCoreNetlifyEvent(event) {
  return buildMusicCoreProxyResponse(event.httpMethod, event.queryStringParameters || {});
}
