import { describe, expect, it } from "vitest";
import { handler } from "../../../netlify/functions/track-share.js";

function buildEvent(overrides = {}) {
  return {
    httpMethod: "GET",
    headers: {
      host: "knobb.netlify.app",
      "x-forwarded-proto": "https",
    },
    queryStringParameters: {
      trackId: "tidal-123",
      title: "Track",
      artist: "Artist",
      album: "Album",
      cover: "/cover.jpg",
      redirect: "/album/tidal-456",
    },
    ...overrides,
  };
}

describe("track-share netlify function", () => {
  it("keeps internal redirect targets", async () => {
    const response = await handler(buildEvent());

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("https://knobb.netlify.app/album/tidal-456");
    expect(response.body).toContain("redirect=%2Falbum%2Ftidal-456");
  });

  it("rejects external redirect targets", async () => {
    const response = await handler(buildEvent({
      queryStringParameters: {
        ...buildEvent().queryStringParameters,
        redirect: "https://evil.example/phish",
      },
    }));

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("https://knobb.netlify.app/");
    expect(response.body).toContain("redirect=%2F");
    expect(response.body).not.toContain("https://evil.example/phish");
  });

  it("normalizes same-origin absolute redirect targets back to internal paths", async () => {
    const response = await handler(buildEvent({
      queryStringParameters: {
        ...buildEvent().queryStringParameters,
        redirect: "https://knobb.netlify.app/embed/track/tidal-123?theme=graphite",
      },
    }));

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("https://knobb.netlify.app/embed/track/tidal-123?theme=graphite");
    expect(response.body).toContain("redirect=%2Fembed%2Ftrack%2Ftidal-123%3Ftheme%3Dgraphite");
  });
});
