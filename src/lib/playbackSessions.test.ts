import { getPlaybackDeviceName } from "@/lib/playbackSessions";

describe("getPlaybackDeviceName", () => {
  const originalUserAgent = navigator.userAgent;

  afterEach(() => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: originalUserAgent,
    });
  });

  it("returns a browser-based device name for Chrome on Mac", () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 Chrome/136.0.0.0 Safari/537.36",
    });

    expect(getPlaybackDeviceName()).toBe("Chrome on Mac");
  });
});
