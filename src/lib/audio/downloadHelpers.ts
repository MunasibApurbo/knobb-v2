import { getTidalImageUrl, getStreamUrl } from "@/lib/api/musicApi";
import { loadLyricsForTrack, resolveLyricsArtistLabel, type SyncedLyricsPayload } from "@/lib/utils/lyricsPanelData";
import { createZipBlob } from "@/lib/utils/simpleZip";
import type { Track } from "@/types/music";

type DownloadCollectionType = "album" | "playlist" | "tracks";

type DownloadCollectionOptions = {
  albumArtist?: string | null;
  collectionType?: DownloadCollectionType;
  coverUrl?: string | null;
  title?: string | null;
  year?: number | null;
};

type DownloadSettings = {
  bulkDownloadMethod: "individual-files" | "zip-archive";
  forceZipAsBlob: boolean;
  downloadLyrics: boolean;
  downloadRomajiLyrics: boolean;
  downloadQuality: "high" | "lossless";
  losslessContainer: "flac" | "source";
  downloadCoverArtSize: number;
  downloadFilenameTemplate: string;
  downloadFolderTemplate: string;
  generateM3U: boolean;
  generateM3U8: boolean;
  generateCue: boolean;
  generateNfo: boolean;
  generateJson: boolean;
  relativePaths: boolean;
  separateDiscs: boolean;
  includeCoverFile: boolean;
};

type PreparedTrackDownload = {
  fileName: string;
  blob: Blob;
  track: Track;
};

type DownloadFileEntry = {
  data: Blob | string;
  name: string;
};

const DEFAULT_DOWNLOAD_SETTINGS: DownloadSettings = {
  bulkDownloadMethod: "individual-files",
  forceZipAsBlob: false,
  downloadLyrics: false,
  downloadRomajiLyrics: false,
  downloadQuality: "high",
  losslessContainer: "flac",
  downloadCoverArtSize: 1280,
  downloadFilenameTemplate: "{trackNumber} - {artist} - {title}",
  downloadFolderTemplate: "{albumTitle} - {albumArtist}",
  generateM3U: true,
  generateM3U8: false,
  generateCue: false,
  generateNfo: false,
  generateJson: false,
  relativePaths: false,
  separateDiscs: false,
  includeCoverFile: false,
};

const ROMAJI_DIGRAPH_MAP: Record<string, string> = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho",
  じゃ: "ja", じゅ: "ju", じょ: "jo",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
};

const ROMAJI_CHAR_MAP: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "wo", ん: "n",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo",
  ゔ: "vu",
};

function sanitizePathSegment(value: string) {
  return value.replace(/[/\\?%*:|"<>]/g, "-").replace(/\s+/g, " ").trim();
}

function safeStorageGetItem(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function normalizeBoolean(value: string | null, fallback: boolean) {
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function normalizeCoverArtSize(value: string | null) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_DOWNLOAD_SETTINGS.downloadCoverArtSize;
  return Math.min(Math.max(Math.round(parsed), 128), 4000);
}

function getDownloadSettings(): DownloadSettings {
  const legacyDownloadFormat = safeStorageGetItem("download-format");
  const storedDownloadQuality = safeStorageGetItem("download-quality");
  const normalizedDownloadQuality =
    storedDownloadQuality === "lossless"
      ? "lossless"
      : storedDownloadQuality === "high"
        ? "high"
        : legacyDownloadFormat === "flac"
          ? "lossless"
          : "high";

  return {
    bulkDownloadMethod:
      safeStorageGetItem("bulk-download-method") === "zip-archive"
        ? "zip-archive"
        : DEFAULT_DOWNLOAD_SETTINGS.bulkDownloadMethod,
    forceZipAsBlob: normalizeBoolean(safeStorageGetItem("force-zip-as-blob"), DEFAULT_DOWNLOAD_SETTINGS.forceZipAsBlob),
    downloadLyrics: normalizeBoolean(safeStorageGetItem("download-lyrics"), DEFAULT_DOWNLOAD_SETTINGS.downloadLyrics),
    downloadRomajiLyrics: normalizeBoolean(safeStorageGetItem("download-romaji-lyrics"), DEFAULT_DOWNLOAD_SETTINGS.downloadRomajiLyrics),
    downloadQuality: normalizedDownloadQuality,
    losslessContainer:
      safeStorageGetItem("lossless-container") === "source"
        ? "source"
        : DEFAULT_DOWNLOAD_SETTINGS.losslessContainer,
    downloadCoverArtSize: normalizeCoverArtSize(safeStorageGetItem("download-cover-art-size")),
    downloadFilenameTemplate: safeStorageGetItem("download-filename-template") || DEFAULT_DOWNLOAD_SETTINGS.downloadFilenameTemplate,
    downloadFolderTemplate: safeStorageGetItem("download-folder-template") || DEFAULT_DOWNLOAD_SETTINGS.downloadFolderTemplate,
    generateM3U: normalizeBoolean(safeStorageGetItem("download-generate-m3u"), DEFAULT_DOWNLOAD_SETTINGS.generateM3U),
    generateM3U8: normalizeBoolean(safeStorageGetItem("download-generate-m3u8"), DEFAULT_DOWNLOAD_SETTINGS.generateM3U8),
    generateCue: normalizeBoolean(safeStorageGetItem("download-generate-cue"), DEFAULT_DOWNLOAD_SETTINGS.generateCue),
    generateNfo: normalizeBoolean(safeStorageGetItem("download-generate-nfo"), DEFAULT_DOWNLOAD_SETTINGS.generateNfo),
    generateJson: normalizeBoolean(safeStorageGetItem("download-generate-json"), DEFAULT_DOWNLOAD_SETTINGS.generateJson),
    relativePaths: normalizeBoolean(safeStorageGetItem("download-relative-paths"), DEFAULT_DOWNLOAD_SETTINGS.relativePaths),
    separateDiscs: normalizeBoolean(safeStorageGetItem("download-separate-discs"), DEFAULT_DOWNLOAD_SETTINGS.separateDiscs),
    includeCoverFile: normalizeBoolean(safeStorageGetItem("download-include-cover-file"), DEFAULT_DOWNLOAD_SETTINGS.includeCoverFile),
  };
}

function blobToUint8Array(blob: Blob) {
  if (typeof blob.arrayBuffer === "function") {
    return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer));
  }
  return new Response(blob).arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

function getExtensionFromContentType(contentType: string) {
  if (contentType.includes("flac")) return "flac";
  if (contentType.includes("mp4") || contentType.includes("m4a")) return "m4a";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return "mp3";
  if (contentType.includes("ogg")) return "ogg";
  if (contentType.includes("wav")) return "wav";
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  return null;
}

function getFileExtensionFromUrl(url: string) {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

async function fetchTrackBlob(track: Track, quality: string) {
  let url = track.streamUrls?.[quality];

  if (!url && track.tidalId) {
    url = await getStreamUrl(track.tidalId, quality);
    if (url) {
      track.streamUrls = {
        ...(track.streamUrls || {}),
        [quality]: url,
      };
      track.streamTypes = {
        ...(track.streamTypes || {}),
        [quality]: "direct",
      };
      track.streamUrl = url;
    }
  }

  if (!url && !track.tidalId) {
    url = track.streamUrl;
  }

  if (!url) {
    throw new Error("No stream URL available for download");
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Network response was not ok");
  }

  return response.blob();
}

function buildTokenMap(
  track: Track,
  collection: DownloadCollectionOptions | undefined,
  trackIndex: number,
) {
  return {
    discNumber: "1",
    trackNumber: String(trackIndex + 1).padStart(2, "0"),
    artist: track.artist || "Unknown Artist",
    title: track.title || "Unknown Title",
    album: track.album || "Unknown Album",
    albumTitle: collection?.title || track.album || "Unknown Album",
    albumArtist: collection?.albumArtist || track.artist || "Unknown Artist",
    year: collection?.year ? String(collection.year) : track.year ? String(track.year) : "",
  } satisfies Record<string, string>;
}

function applyTemplate(template: string, tokenMap: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, token: string) => sanitizePathSegment(tokenMap[token] ?? ""));
}

function toHiragana(value: string) {
  return value.replace(/[\u30a1-\u30f6]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
}

function transliterateKanaToRomaji(value: string) {
  const normalized = toHiragana(value.normalize("NFKC"));
  let result = "";

  for (let index = 0; index < normalized.length; index += 1) {
    const current = normalized[index];
    const next = normalized[index + 1] || "";
    const digraph = `${current}${next}`;

    if (current === "っ") {
      const nextDigraph = ROMAJI_DIGRAPH_MAP[`${next}${normalized[index + 2] || ""}`];
      const nextRomaji = nextDigraph || ROMAJI_CHAR_MAP[next] || "";
      result += nextRomaji.charAt(0);
      continue;
    }

    if (current === "ー") {
      const lastCharacter = result[result.length - 1] || "";
      if (/[aeiou]/.test(lastCharacter)) {
        result += lastCharacter;
      }
      continue;
    }

    if (ROMAJI_DIGRAPH_MAP[digraph]) {
      result += ROMAJI_DIGRAPH_MAP[digraph];
      index += 1;
      continue;
    }

    if (ROMAJI_CHAR_MAP[current]) {
      result += ROMAJI_CHAR_MAP[current];
      continue;
    }

    result += current;
  }

  return result;
}

function buildTrackBaseName(
  track: Track,
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
  trackIndex: number,
) {
  const tokenMap = buildTokenMap(track, collection, trackIndex);
  const templatedName = applyTemplate(settings.downloadFilenameTemplate, tokenMap);
  const fallbackName = `${sanitizePathSegment(track.artist || "Unknown Artist")} - ${sanitizePathSegment(track.title || "Unknown Title")}`;
  return templatedName.replace(/\s+/g, " ").trim() || fallbackName;
}

function buildCollectionFolderName(
  tracks: Track[],
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
) {
  const leadTrack = tracks[0];
  const tokenMap = buildTokenMap(leadTrack, collection, 0);
  const raw = settings.downloadFolderTemplate
    .split("/")
    .map((segment) => applyTemplate(segment, tokenMap).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("/");

  if (raw) return raw;

  const fallbackTitle = collection?.title || leadTrack.album || "Knobb Download";
  return sanitizePathSegment(fallbackTitle);
}

function resolveTrackExtension(blob: Blob, quality: string, settings: DownloadSettings) {
  const detected = getExtensionFromContentType(blob.type) || "m4a";
  if (quality === "LOSSLESS" && settings.losslessContainer === "flac") {
    return detected === "m4a" ? "flac" : detected;
  }
  return detected;
}

function serializeLyricsAsLrc(lyrics: SyncedLyricsPayload, useRomaji: boolean) {
  if (lyrics.lines.length === 0) return "";
  return lyrics.lines
    .map((line) => {
      const text = useRomaji ? transliterateKanaToRomaji(line.text) : line.text;
      if (!lyrics.isSynced) {
        return text;
      }

      const totalSeconds = line.timeMs / 1000;
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds - minutes * 60;
      const secondsLabel = seconds.toFixed(2).padStart(5, "0");
      return `[${String(minutes).padStart(2, "0")}:${secondsLabel}]${text}`;
    })
    .join("\n");
}

async function maybeBuildLyricsFile(track: Track, settings: DownloadSettings, baseName: string) {
  if (!settings.downloadLyrics) return null;

  try {
    const artistLabel = resolveLyricsArtistLabel(track);
    const albumLabel = track.album || "";
    const lyrics = await loadLyricsForTrack(track, artistLabel, albumLabel);
    if (!lyrics || lyrics.lines.length === 0) return null;

    return {
      name: `${baseName}.lrc`,
      data: serializeLyricsAsLrc(lyrics, settings.downloadRomajiLyrics),
    } satisfies DownloadFileEntry;
  } catch {
    return null;
  }
}

async function maybeBuildCoverFile(
  tracks: Track[],
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
) {
  if (!settings.includeCoverFile) return null;

  const coverUrl = resolveCoverUrl(collection?.coverUrl || tracks[0]?.coverUrl || "", settings.downloadCoverArtSize);
  if (!coverUrl) return null;

  try {
    const response = await fetch(coverUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    const extension = getExtensionFromContentType(blob.type) || getFileExtensionFromUrl(coverUrl) || "jpg";
    return {
      name: `cover.${extension}`,
      data: blob,
    } satisfies DownloadFileEntry;
  } catch {
    return null;
  }
}

function resolveCoverUrl(coverUrl: string, size: number) {
  if (!coverUrl) return null;
  if (/resources\.tidal\.com/i.test(coverUrl)) {
    return coverUrl.replace(/\/\d+x\d+\.jpg$/i, `/${size}x${size}.jpg`);
  }
  return coverUrl;
}

function triggerBrowserDownload(fileName: string, blob: Blob) {
  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.style.display = "none";
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  window.URL.revokeObjectURL(blobUrl);
  document.body.removeChild(anchor);
}

async function saveZipBlob(fileName: string, blob: Blob, forceBlob: boolean) {
  type SaveFilePickerWindow = Window & {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{ accept: Record<string, string[]>; description: string }>;
    }) => Promise<{
      createWritable: () => Promise<{ close: () => Promise<void>; write: (data: Blob) => Promise<void> }>;
    }>;
  };

  const pickerWindow = window as SaveFilePickerWindow;
  if (!forceBlob && typeof pickerWindow.showSaveFilePicker === "function") {
    const handle = await pickerWindow.showSaveFilePicker({
      suggestedName: fileName,
      types: [{ description: "ZIP archive", accept: { "application/zip": [".zip"] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return;
  }

  triggerBrowserDownload(fileName, blob);
}

async function prepareTrackDownload(
  track: Track,
  quality: string,
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
  trackIndex: number,
): Promise<PreparedTrackDownload> {
  const blob = await fetchTrackBlob(track, quality);
  const extension = resolveTrackExtension(blob, quality, settings);
  const fileName = `${buildTrackBaseName(track, settings, collection, trackIndex)}.${extension}`;
  return { fileName, blob, track };
}

function buildPlaylistText(
  filePaths: string[],
  tracks: Track[],
  title: string,
  extended: boolean,
) {
  const lines = extended ? ["#EXTM3U", `#PLAYLIST:${title}`] : [];
  filePaths.forEach((filePath, index) => {
    if (extended) {
      lines.push(`#EXTINF:${Math.max(0, Math.round(tracks[index]?.duration ?? 0))},${tracks[index]?.artist || "Unknown Artist"} - ${tracks[index]?.title || "Unknown Title"}`);
    }
    lines.push(filePath);
  });
  return `${lines.join("\n")}\n`;
}

function buildCueText(filePaths: string[], tracks: Track[], title: string, albumArtist: string) {
  const lines = [
    `TITLE "${title.replace(/"/g, "'")}"`,
    `PERFORMER "${albumArtist.replace(/"/g, "'")}"`,
  ];

  filePaths.forEach((filePath, index) => {
    lines.push(`FILE "${filePath.replace(/"/g, "'")}" WAVE`);
    lines.push(`  TRACK ${String(index + 1).padStart(2, "0")} AUDIO`);
    lines.push(`    TITLE "${(tracks[index]?.title || "Unknown Title").replace(/"/g, "'")}"`);
    lines.push(`    PERFORMER "${(tracks[index]?.artist || albumArtist).replace(/"/g, "'")}"`);
    lines.push("    INDEX 01 00:00:00");
  });

  return `${lines.join("\n")}\n`;
}

function buildNfoText(tracks: Track[], title: string, collectionType: DownloadCollectionType, albumArtist: string) {
  const lines = [
    `Title: ${title}`,
    `Type: ${collectionType}`,
    `Artist: ${albumArtist}`,
    `Tracks: ${tracks.length}`,
    "",
    "Tracklist:",
    ...tracks.map((track, index) => `${String(index + 1).padStart(2, "0")}. ${track.artist} - ${track.title}`),
  ];
  return `${lines.join("\n")}\n`;
}

function buildJsonText(tracks: Track[], title: string, collectionType: DownloadCollectionType, albumArtist: string) {
  return JSON.stringify({
    generatedAt: new Date().toISOString(),
    collectionType,
    title,
    albumArtist,
    tracks: tracks.map((track, index) => ({
      index: index + 1,
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      year: track.year,
      duration: track.duration,
      source: track.source || null,
      tidalId: track.tidalId || null,
    })),
  }, null, 2);
}

async function createBulkSupplementaryFiles(
  preparedTracks: PreparedTrackDownload[],
  tracks: Track[],
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
  collectionFolderName: string,
) {
  const collectionTitle = collection?.title || tracks[0]?.album || "Knobb Download";
  const albumArtist = collection?.albumArtist || tracks[0]?.artist || "Unknown Artist";
  const collectionType = collection?.collectionType || "tracks";
  const playlistBaseName = sanitizePathSegment(collectionTitle) || "knobb-download";
  const relativeTrackPaths = preparedTracks.map((entry) => {
    if (settings.separateDiscs) {
      return `Disc 1/${entry.fileName}`;
    }
    return entry.fileName;
  });
  const playlistPaths = settings.relativePaths
    ? relativeTrackPaths
    : relativeTrackPaths.map((path) => `${collectionFolderName}/${path}`);

  const files: DownloadFileEntry[] = [];

  if (settings.generateM3U) {
    files.push({
      name: `${playlistBaseName}.m3u`,
      data: buildPlaylistText(playlistPaths, tracks, collectionTitle, false),
    });
  }

  if (settings.generateM3U8) {
    files.push({
      name: `${playlistBaseName}.m3u8`,
      data: buildPlaylistText(playlistPaths, tracks, collectionTitle, true),
    });
  }

  if (settings.generateCue) {
    files.push({
      name: `${playlistBaseName}.cue`,
      data: buildCueText(playlistPaths, tracks, collectionTitle, albumArtist),
    });
  }

  if (settings.generateNfo) {
    files.push({
      name: `${playlistBaseName}.nfo`,
      data: buildNfoText(tracks, collectionTitle, collectionType, albumArtist),
    });
  }

  if (settings.generateJson) {
    files.push({
      name: `${playlistBaseName}.json`,
      data: buildJsonText(tracks, collectionTitle, collectionType, albumArtist),
    });
  }

  const coverFile = await maybeBuildCoverFile(tracks, settings, collection);
  if (coverFile) {
    files.push(coverFile);
  }

  return files;
}

async function buildZipEntries(
  preparedTracks: PreparedTrackDownload[],
  tracks: Track[],
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
) {
  const collectionFolderName = buildCollectionFolderName(tracks, settings, collection);
  const entries: Array<{ data: Uint8Array; name: string }> = [];

  for (let index = 0; index < preparedTracks.length; index += 1) {
    const preparedTrack = preparedTracks[index];
    const trackPath = settings.separateDiscs
      ? `${collectionFolderName}/Disc 1/${preparedTrack.fileName}`
      : `${collectionFolderName}/${preparedTrack.fileName}`;
    entries.push({
      name: trackPath,
      data: await blobToUint8Array(preparedTrack.blob),
    });

    const baseName = preparedTrack.fileName.replace(/\.[^.]+$/, "");
    const lyricsFile = await maybeBuildLyricsFile(preparedTrack.track, settings, baseName);
    if (lyricsFile) {
      const lyricsPath = settings.separateDiscs
        ? `${collectionFolderName}/Disc 1/${lyricsFile.name}`
        : `${collectionFolderName}/${lyricsFile.name}`;
      entries.push({
        name: lyricsPath,
        data: new TextEncoder().encode(lyricsFile.data),
      });
    }
  }

  const supplementaryFiles = await createBulkSupplementaryFiles(
    preparedTracks,
    tracks,
    settings,
    collection,
    collectionFolderName,
  );

  for (const file of supplementaryFiles) {
    const entryPath = `${collectionFolderName}/${file.name}`;
    entries.push({
      name: entryPath,
      data: typeof file.data === "string"
        ? new TextEncoder().encode(file.data)
        : await blobToUint8Array(file.data),
    });
  }

  return { collectionFolderName, entries };
}

async function downloadIndividualFiles(
  preparedTracks: PreparedTrackDownload[],
  tracks: Track[],
  settings: DownloadSettings,
  collection: DownloadCollectionOptions | undefined,
) {
  for (let index = 0; index < preparedTracks.length; index += 1) {
    const preparedTrack = preparedTracks[index];
    triggerBrowserDownload(preparedTrack.fileName, preparedTrack.blob);

    const baseName = preparedTrack.fileName.replace(/\.[^.]+$/, "");
    const lyricsFile = await maybeBuildLyricsFile(preparedTrack.track, settings, baseName);
    if (lyricsFile) {
      triggerBrowserDownload(lyricsFile.name, new Blob([lyricsFile.data], { type: "text/plain;charset=utf-8" }));
    }
  }

  const collectionFolderName = buildCollectionFolderName(tracks, settings, collection);
  const supplementaryFiles = await createBulkSupplementaryFiles(
    preparedTracks,
    tracks,
    settings,
    collection,
    collectionFolderName,
  );

  for (const file of supplementaryFiles) {
    const blob = typeof file.data === "string"
      ? new Blob([file.data], { type: "text/plain;charset=utf-8" })
      : file.data;
    triggerBrowserDownload(file.name, blob);
  }
}

/**
 * Downloads a track to the local machine by fetching its audio blob
 * and triggering an anchor tag download.
 */
export async function downloadTrack(track: Track, quality: string = "HIGH") {
  try {
    const settings = getDownloadSettings();
    const preparedTrack = await prepareTrackDownload(track, quality, settings, undefined, 0);
    triggerBrowserDownload(preparedTrack.fileName, preparedTrack.blob);

    const baseName = preparedTrack.fileName.replace(/\.[^.]+$/, "");
    const lyricsFile = await maybeBuildLyricsFile(track, settings, baseName);
    if (lyricsFile) {
      triggerBrowserDownload(lyricsFile.name, new Blob([lyricsFile.data], { type: "text/plain;charset=utf-8" }));
    }

    const coverFile = await maybeBuildCoverFile([track], settings, {
      title: track.album,
      coverUrl: track.coverUrl,
      albumArtist: track.artist,
      collectionType: "tracks",
      year: track.year,
    });
    if (coverFile) {
      triggerBrowserDownload(coverFile.name, coverFile.data as Blob);
    }

    return true;
  } catch (error) {
    console.error("Failed to download track:", error);
    return false;
  }
}

export async function downloadTracks(
  tracks: Track[],
  quality: string = "HIGH",
  collection?: DownloadCollectionOptions,
) {
  const settings = getDownloadSettings();
  let successCount = 0;

  try {
    const preparedTracks: PreparedTrackDownload[] = [];

    for (let index = 0; index < tracks.length; index += 1) {
      const preparedTrack = await prepareTrackDownload(tracks[index], quality, settings, collection, index);
      preparedTracks.push(preparedTrack);
    }

    if (preparedTracks.length === 0) {
      return {
        successCount: 0,
        failureCount: tracks.length,
        total: tracks.length,
      };
    }

    if (settings.bulkDownloadMethod === "zip-archive") {
      const { collectionFolderName, entries } = await buildZipEntries(preparedTracks, tracks, settings, collection);
      const zipBlob = createZipBlob(entries);
      await saveZipBlob(`${sanitizePathSegment(collectionFolderName) || "knobb-download"}.zip`, zipBlob, settings.forceZipAsBlob);
      successCount = preparedTracks.length;
    } else {
      await downloadIndividualFiles(preparedTracks, tracks, settings, collection);
      successCount = preparedTracks.length;
    }
  } catch (error) {
    console.error("Failed to download tracks:", error);
  }

  return {
    successCount,
    failureCount: Math.max(tracks.length - successCount, 0),
    total: tracks.length,
  };
}

export { getTidalImageUrl };
