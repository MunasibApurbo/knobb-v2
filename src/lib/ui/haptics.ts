type HapticKind = "selection" | "panel-open" | "panel-close";

type TelegramHapticFeedback = {
  impactOccurred?: (style: "light" | "medium" | "heavy" | "rigid" | "soft") => void;
  notificationOccurred?: (type: "error" | "success" | "warning") => void;
  selectionChanged?: () => void;
};

type WebkitMessageHandler = {
  postMessage: (message: unknown) => void;
};

type HapticWindow = Window & typeof globalThis & {
  Telegram?: {
    WebApp?: {
      HapticFeedback?: TelegramHapticFeedback;
    };
  };
  webkit?: {
    messageHandlers?: Record<string, WebkitMessageHandler | undefined>;
  };
};

const HAPTIC_EVENT_NAME = "knobb:haptic";
const WEBKIT_HAPTIC_HANDLER_NAMES = ["haptics", "haptic", "taptic", "impactFeedback"] as const;
const HAPTIC_IMPACT_STYLE: Record<HapticKind, "light" | "medium"> = {
  selection: "light",
  "panel-open": "medium",
  "panel-close": "light",
};
const HAPTIC_VIBRATION_PATTERN: Record<HapticKind, number | number[]> = {
  selection: 6,
  "panel-open": [10, 28, 6],
  "panel-close": 8,
};

function dispatchHapticEvent(kind: HapticKind) {
  if (typeof window === "undefined") return;

  window.dispatchEvent(new CustomEvent(HAPTIC_EVENT_NAME, {
    detail: {
      kind,
      style: HAPTIC_IMPACT_STYLE[kind],
    },
  }));
}

function tryTelegramHaptics(kind: HapticKind, targetWindow: HapticWindow) {
  const feedback = targetWindow.Telegram?.WebApp?.HapticFeedback;
  if (!feedback) return false;

  if (kind === "selection" && typeof feedback.selectionChanged === "function") {
    feedback.selectionChanged();
    return true;
  }

  if (typeof feedback.impactOccurred === "function") {
    feedback.impactOccurred(HAPTIC_IMPACT_STYLE[kind]);
    return true;
  }

  return false;
}

function tryWebkitHaptics(kind: HapticKind, targetWindow: HapticWindow) {
  const handlers = targetWindow.webkit?.messageHandlers;
  if (!handlers) return false;

  for (const name of WEBKIT_HAPTIC_HANDLER_NAMES) {
    const handler = handlers[name];
    if (!handler) continue;

    handler.postMessage({
      type: "impact",
      kind,
      style: HAPTIC_IMPACT_STYLE[kind],
      vibrationPattern: HAPTIC_VIBRATION_PATTERN[kind],
    });
    return true;
  }

  return false;
}

function tryVibrate(kind: HapticKind) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return false;
  }

  return navigator.vibrate(HAPTIC_VIBRATION_PATTERN[kind]);
}

export function triggerHaptic(kind: HapticKind) {
  if (typeof window === "undefined") return false;

  dispatchHapticEvent(kind);

  const targetWindow = window as HapticWindow;

  if (tryTelegramHaptics(kind, targetWindow)) {
    return true;
  }

  if (tryWebkitHaptics(kind, targetWindow)) {
    return true;
  }

  return tryVibrate(kind);
}

export function triggerRightPanelHaptic(action: "open" | "close") {
  return triggerHaptic(action === "open" ? "panel-open" : "panel-close");
}
