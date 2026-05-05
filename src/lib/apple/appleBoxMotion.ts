const APPLE_BOX_SELECTOR = [
  ".website-panel-surface",
  ".page-panel",
  ".media-card-shell",
  ".detail-action-button",
  ".website-menu-surface",
  ".website-overlay-surface",
].join(", ");

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function updateAppleBoxOrigin(target: EventTarget | null, clientX: number, clientY: number) {
  if (!(target instanceof Element)) {
    return;
  }

  const box = target.closest<HTMLElement>(APPLE_BOX_SELECTOR);
  if (!box) {
    return;
  }

  const rect = box.getBoundingClientRect();
  const originX = clamp(clientX - rect.left, 0, rect.width);
  const originY = clamp(clientY - rect.top, 0, rect.height);
  const driftX = clamp((originX - rect.width / 2) * 0.14, -18, 18);
  const driftY = clamp((originY - rect.height / 2) * 0.14, -18, 18);

  box.style.setProperty("--apple-box-origin", `${originX}px ${originY}px`);
  box.style.setProperty("--apple-box-shift-x", `${driftX}px`);
  box.style.setProperty("--apple-box-shift-y", `${driftY}px`);
}

function centerAppleBoxOrigin(target: EventTarget | null) {
  if (!(target instanceof Element)) {
    return;
  }

  const box = target.closest<HTMLElement>(APPLE_BOX_SELECTOR);
  if (!box) {
    return;
  }

  box.style.setProperty("--apple-box-origin", "center");
  box.style.setProperty("--apple-box-shift-x", "0px");
  box.style.setProperty("--apple-box-shift-y", "0px");
}

export function installAppleBoxMotion(target: Document = document) {
  const windowTarget = target.defaultView;
  if (!windowTarget?.matchMedia?.("(hover: hover) and (pointer: fine)").matches) {
    return () => undefined;
  }

  let frameId = 0;
  let pendingTarget: EventTarget | null = null;
  let pendingClientX = 0;
  let pendingClientY = 0;

  const flushPointerUpdate = () => {
    frameId = 0;
    updateAppleBoxOrigin(pendingTarget, pendingClientX, pendingClientY);
  };

  const queuePointerUpdate = (event: PointerEvent) => {
    pendingTarget = event.target;
    pendingClientX = event.clientX;
    pendingClientY = event.clientY;

    if (frameId) {
      return;
    }

    frameId = windowTarget.requestAnimationFrame(flushPointerUpdate);
  };

  const handlePointerMove = (event: PointerEvent) => {
    queuePointerUpdate(event);
  };

  const handlePointerDown = (event: PointerEvent) => {
    queuePointerUpdate(event);
  };

  const handleFocusIn = (event: FocusEvent) => {
    centerAppleBoxOrigin(event.target);
  };

  target.addEventListener("pointermove", handlePointerMove, true);
  target.addEventListener("pointerdown", handlePointerDown, true);
  target.addEventListener("focusin", handleFocusIn, true);

  return () => {
    if (frameId) {
      windowTarget.cancelAnimationFrame(frameId);
    }
    target.removeEventListener("pointermove", handlePointerMove, true);
    target.removeEventListener("pointerdown", handlePointerDown, true);
    target.removeEventListener("focusin", handleFocusIn, true);
  };
}
