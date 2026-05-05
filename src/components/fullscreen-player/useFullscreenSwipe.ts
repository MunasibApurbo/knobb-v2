import { useCallback, useEffect, useRef } from "react";

export type SwipeSession = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  locked: boolean;
};

const FULLSCREEN_EXIT_SWIPE_LOCK_PX = 18;
const FULLSCREEN_EXIT_SWIPE_COMMIT_PX = 84;
export const FULLSCREEN_EXIT_SWIPE_IGNORE_SELECTOR =
  "button, a, input, textarea, select, summary, [role='button'], [role='slider'], [data-radix-scroll-area-viewport], [data-prevent-fullscreen-swipe='true']";

type UseFullscreenSwipeOptions = {
  isTouchCapableDevice: boolean;
  closeFullScreen: () => void;
};

export function useFullscreenSwipe({ isTouchCapableDevice, closeFullScreen }: UseFullscreenSwipeOptions) {
  const swipeSessionRef = useRef<SwipeSession | null>(null);

  const clearSwipeSession = useCallback(() => {
    swipeSessionRef.current = null;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const clearGesture = () => {
      clearSwipeSession();
    };

    window.addEventListener("blur", clearGesture);
    window.addEventListener("pointercancel", clearGesture, true);

    return () => {
      window.removeEventListener("blur", clearGesture);
      window.removeEventListener("pointercancel", clearGesture, true);
    };
  }, [clearSwipeSession]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isTouchCapableDevice || (event.pointerType && event.pointerType !== "touch")) return;
      if (
        event.target instanceof Element &&
        event.target.closest(FULLSCREEN_EXIT_SWIPE_IGNORE_SELECTOR)
      ) {
        return;
      }

      swipeSessionRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        locked: false,
      };
    },
    [isTouchCapableDevice],
  );

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const session = swipeSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    session.lastX = event.clientX;
    session.lastY = event.clientY;

    const deltaX = event.clientX - session.startX;
    const deltaY = event.clientY - session.startY;
    const absDeltaX = Math.abs(deltaX);
    const absDeltaY = Math.abs(deltaY);

    if (!session.locked) {
      if (absDeltaX >= FULLSCREEN_EXIT_SWIPE_LOCK_PX && absDeltaX > absDeltaY) {
        clearSwipeSession();
        return;
      }

      if (absDeltaY < FULLSCREEN_EXIT_SWIPE_LOCK_PX || absDeltaY <= absDeltaX) {
        return;
      }

      if (deltaY <= 0) {
        clearSwipeSession();
        return;
      }

      session.locked = true;
    }

    event.preventDefault();
  }, [clearSwipeSession]);

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const session = swipeSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const deltaX = session.lastX - session.startX;
    const deltaY = session.lastY - session.startY;
    const locked = session.locked;
    clearSwipeSession();

    if (!locked) return;
    if (Math.abs(deltaX) > Math.abs(deltaY) || deltaY < FULLSCREEN_EXIT_SWIPE_COMMIT_PX) {
      return;
    }

    closeFullScreen();
  }, [clearSwipeSession, closeFullScreen]);

  const onPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const session = swipeSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    clearSwipeSession();
  }, [clearSwipeSession]);

  return {
    swipeSessionRef,
    clearSwipeSession,
    swipeHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
