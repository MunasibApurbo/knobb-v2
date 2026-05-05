const API_INSTANCE_POOL = [
  "https://aether.squid.wtf",
  "https://zeus.squid.wtf",
  "https://kraken.squid.wtf",
  "https://phoenix.squid.wtf",
  "https://shiva.squid.wtf",
  "https://chaos.squid.wtf",
  "https://triton.squid.wtf",
  "https://maus.qqdl.site",
  "https://vogel.qqdl.site",
  "https://katze.qqdl.site",
  "https://hund.qqdl.site",
  "https://wolf.qqdl.site",
  "https://tidal-api.binimum.org",
  "https://tidal.kinoplus.online",
];

const DEFAULT_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  Vary: "Origin",
};

function isJsonLikeContentType(value) {
  const normalized = String(value || "").toLowerCase();
  return !normalized || normalized.includes("json") || normalized.includes("+json") || normalized.includes("javascript");
}

function isValidLimit(value) {
  return typeof value === "string" && /^\d+$/.test(value);
}

function buildCandidateUrls(queryStringParameters = {}) {
  const query = queryStringParameters.query?.trim();
  if (!query) {
    return null;
  }

  const rawLimit = queryStringParameters.limit?.trim();
  const limit = isValidLimit(rawLimit)
    ? Math.min(Math.max(Number.parseInt(rawLimit, 10), 1), 25)
    : 10;

  return API_INSTANCE_POOL.map((baseUrl) => `${baseUrl}/search/?s=${encodeURIComponent(query)}&limit=${limit}`);
}

async function fetchWithTimeout(target, timeoutMs = 3500) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(target, {
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFirstSuccessful(targets) {
  let lastError = null;

  for (const target of targets) {
    try {
      const response = await fetchWithTimeout(target);
      if (!response.ok) {
        continue;
      }

      const contentType = response.headers.get("content-type");
      if (!isJsonLikeContentType(contentType)) {
        continue;
      }

      return response;
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) {
    throw lastError;
  }

  throw new Error("No TIDAL search upstream responded");
}

async function buildSearchProxyResponse(method, queryStringParameters = {}) {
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

  const targets = buildCandidateUrls(queryStringParameters);
  if (!targets) {
    return {
      statusCode: 400,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: "Invalid TIDAL search query" }),
    };
  }

  try {
    const upstream = await fetchFirstSuccessful(targets);
    const body = Buffer.from(await upstream.arrayBuffer()).toString("utf8");

    return {
      statusCode: upstream.status,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=30",
      },
      body,
    };
  } catch (error) {
    console.error("tidal-search-proxy error", error);
    return {
      statusCode: 502,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ error: "Failed to load upstream TIDAL search data" }),
    };
  }
}

export async function proxyTidalSearchHttpRequest(req, res) {
  const requestUrl = new URL(req.url || "/api/tidal-search", "http://localhost");
  const response = await buildSearchProxyResponse(req.method || "GET", Object.fromEntries(requestUrl.searchParams.entries()));

  res.statusCode = response.statusCode;
  for (const [key, value] of Object.entries(response.headers)) {
    res.setHeader(key, value);
  }
  res.end(response.body);
}

export async function proxyTidalSearchNetlifyEvent(event) {
  return buildSearchProxyResponse(event.httpMethod, event.queryStringParameters || {});
}
