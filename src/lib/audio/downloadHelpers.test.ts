import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { downloadTrack, downloadTracks } from "@/lib/audio/downloadHelpers";
import type { Track } from "@/types/music";

const downloadHelpersMocks = vi.hoisted(() => ({
  loadLyricsForTrack: vi.fn(),
  resolveLyricsArtistLabel: vi.fn((track: Track) => track.artist),
  getStreamUrl: vi.fn(),
}));

vi.mock("@/lib/utils/lyricsPanelData", () => ({
  loadLyricsForTrack: downloadHelpersMocks.loadLyricsForTrack,
  resolveLyricsArtistLabel: downloadHelpersMocks.resolveLyricsArtistLabel,
}));

vi.mock("@/lib/api/musicApi", () => ({
  getStreamUrl: downloadHelpersMocks.getStreamUrl,
  getTidalImageUrl: (coverId: string) => coverId,
}));

const baseTrack: Track = {
  id: "track-1",
  title: "Here All Night",
  artist: "Demi Lovato",
  album: "Holy Fvck",
  artists: [{ id: 3544816, name: "Demi Lovato" }],
  artistId: 3544816,
  coverUrl: "https://example.com/cover.jpg",
  duration: 180,
  year: 2022,
  canvasColor: "0 0% 0%",
  source: "tidal",
  streamUrl: "https://example.com/audio.mp3",
  streamUrls: {
    HIGH: "https://example.com/audio.mp3",
  },
  isVideo: false,
};

function readBlobAsText(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("downloadHelpers", () => {
  const recordedDownloads: Array<{ blob: Blob; fileName: string }> = [];
  let createObjectUrlSpy: ReturnType<typeof vi.fn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.fn>;
  let anchorClickSpy: ReturnType<typeof vi.fn>;
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    recordedDownloads.length = 0;
    const storage = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
        clear: () => {
          storage.clear();
        },
      },
    });
    downloadHelpersMocks.loadLyricsForTrack.mockReset();
    downloadHelpersMocks.resolveLyricsArtistLabel.mockImplementation((track: Track) => track.artist);
    downloadHelpersMocks.getStreamUrl.mockReset();

    createObjectUrlSpy = vi.fn((blob: Blob) => {
      recordedDownloads.push({ blob, fileName: "" });
      return `blob:mock-${recordedDownloads.length}`;
    });
    revokeObjectUrlSpy = vi.fn();
    anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      const lastDownload = recordedDownloads[recordedDownloads.length - 1];
      if (lastDownload) {
        lastDownload.fileName = this.download;
      }
    });

    Object.defineProperty(window.URL, "createObjectURL", {
      configurable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectUrlSpy,
    });

    fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("cover")) {
        return new Response("cover-bytes", {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        });
      }

      return new Response("audio-bytes", {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    });
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
    anchorClickSpy?.mockRestore();
  });

  it("uses filename templates and sidecar download settings for single-track downloads", async () => {
    localStorage.setItem("download-filename-template", "{artist} - {title}");
    localStorage.setItem("download-lyrics", "true");
    localStorage.setItem("download-romaji-lyrics", "true");
    localStorage.setItem("download-include-cover-file", "true");
    downloadHelpersMocks.loadLyricsForTrack.mockResolvedValue({
      isSynced: true,
      lyricsProvider: "Test",
      lines: [
        { timeMs: 1000, text: "かな" },
      ],
    });

    const success = await downloadTrack({ ...baseTrack }, "HIGH");

    expect(success).toBe(true);
    expect(recordedDownloads.map((entry) => entry.fileName)).toEqual([
      "Demi Lovato - Here All Night.mp3",
      "Demi Lovato - Here All Night.lrc",
      "cover.jpg",
    ]);
    expect(await readBlobAsText(recordedDownloads[1].blob)).toContain("kana");
    expect(revokeObjectUrlSpy).toHaveBeenCalledTimes(3);
  });

  it("builds a zip archive that reflects bulk download settings", async () => {
    localStorage.setItem("bulk-download-method", "zip-archive");
    localStorage.setItem("force-zip-as-blob", "true");
    localStorage.setItem("download-lyrics", "true");
    localStorage.setItem("download-generate-m3u", "true");
    localStorage.setItem("download-generate-json", "true");
    localStorage.setItem("download-include-cover-file", "true");
    downloadHelpersMocks.loadLyricsForTrack.mockResolvedValue({
      isSynced: true,
      lyricsProvider: "Test",
      lines: [
        { timeMs: 1000, text: "First line" },
      ],
    });

    const result = await downloadTracks(
      [{ ...baseTrack }],
      "HIGH",
      {
        title: "My Playlist",
        coverUrl: "https://example.com/cover.jpg",
        collectionType: "playlist",
      },
    );

    expect(result.successCount).toBe(1);
    expect(recordedDownloads).toHaveLength(1);
    expect(recordedDownloads[0].fileName).toBe("My Playlist - Demi Lovato.zip");

    const zipText = await readBlobAsText(recordedDownloads[0].blob);
    expect(zipText).toContain("My Playlist - Demi Lovato/01 - Demi Lovato - Here All Night.mp3");
    expect(zipText).toContain("My Playlist - Demi Lovato/01 - Demi Lovato - Here All Night.lrc");
    expect(zipText).toContain("My Playlist - Demi Lovato/My Playlist.m3u");
    expect(zipText).toContain("My Playlist - Demi Lovato/My Playlist.json");
    expect(zipText).toContain("My Playlist - Demi Lovato/cover.jpg");
  });
});
