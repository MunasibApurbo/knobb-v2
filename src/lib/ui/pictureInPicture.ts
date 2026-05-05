type PictureInPictureDocument = Document & {
  exitPictureInPicture?: () => Promise<void>;
  pictureInPictureElement?: Element | null;
  pictureInPictureEnabled?: boolean;
};

type WebKitPresentationMode = "inline" | "picture-in-picture" | "fullscreen";

type PictureInPictureVideo = HTMLVideoElement & {
  disablePictureInPicture?: boolean;
  requestPictureInPicture?: () => Promise<unknown>;
  webkitPresentationMode?: WebKitPresentationMode;
  webkitSetPresentationMode?: (mode: WebKitPresentationMode) => void;
  webkitSupportsPresentationMode?: (mode: WebKitPresentationMode) => boolean;
};

function getPictureInPictureDocument() {
  if (typeof document === "undefined") {
    return null;
  }

  return document as PictureInPictureDocument;
}

function getPictureInPictureVideo(mediaElement: HTMLVideoElement | null | undefined) {
  if (!(mediaElement instanceof HTMLVideoElement)) {
    return null;
  }

  return mediaElement as PictureInPictureVideo;
}

function supportsWebKitPictureInPicture(mediaElement: PictureInPictureVideo) {
  if (typeof mediaElement.webkitSetPresentationMode !== "function") {
    return false;
  }

  if (typeof mediaElement.webkitSupportsPresentationMode !== "function") {
    return true;
  }

  try {
    return mediaElement.webkitSupportsPresentationMode("picture-in-picture");
  } catch {
    return false;
  }
}

export function canUsePictureInPicture(mediaElement: HTMLVideoElement | null | undefined) {
  const pipMediaElement = getPictureInPictureVideo(mediaElement);
  if (!pipMediaElement || pipMediaElement.disablePictureInPicture) {
    return false;
  }

  if (typeof pipMediaElement.requestPictureInPicture === "function") {
    return true;
  }

  return supportsWebKitPictureInPicture(pipMediaElement);
}

export function isPictureInPictureActive(mediaElement: HTMLVideoElement | null | undefined) {
  const pipMediaElement = getPictureInPictureVideo(mediaElement);
  if (!pipMediaElement) {
    return false;
  }

  const pipDocument = getPictureInPictureDocument();
  if (pipDocument?.pictureInPictureElement === pipMediaElement) {
    return true;
  }

  return pipMediaElement.webkitPresentationMode === "picture-in-picture";
}

export async function togglePictureInPicture(mediaElement: HTMLVideoElement | null | undefined) {
  const pipMediaElement = getPictureInPictureVideo(mediaElement);
  if (!pipMediaElement || pipMediaElement.disablePictureInPicture) {
    return false;
  }

  const pipDocument = getPictureInPictureDocument();

  if (typeof pipMediaElement.requestPictureInPicture === "function") {
    try {
      if (pipDocument?.pictureInPictureElement === pipMediaElement) {
        await pipDocument.exitPictureInPicture?.();
        return true;
      }

      if (pipDocument?.pictureInPictureElement && typeof pipDocument.exitPictureInPicture === "function") {
        await pipDocument.exitPictureInPicture().catch(() => undefined);
      }

      await pipMediaElement.requestPictureInPicture();
      return true;
    } catch {
      return false;
    }
  }

  if (!supportsWebKitPictureInPicture(pipMediaElement)) {
    return false;
  }

  try {
    pipMediaElement.webkitSetPresentationMode?.(
      pipMediaElement.webkitPresentationMode === "picture-in-picture"
        ? "inline"
        : "picture-in-picture",
    );
    return true;
  } catch {
    return false;
  }
}
