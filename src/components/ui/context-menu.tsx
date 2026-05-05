import * as React from "react";
import * as ContextMenuPrimitive from "@radix-ui/react-context-menu";
import { Check, ChevronRight, Circle } from "@/lib/icons/lucide-wrapper";

import {
  MENU_ITEM_CLASS,
  MENU_LABEL_CLASS,
  MENU_SEPARATOR_CLASS,
  MENU_SURFACE_CLASS,
} from "@/components/ui/surfaceStyles";
import { triggerHaptic } from "@/lib/ui/haptics";
import { cn } from "@/lib/utils/utils";

type PointerOrigin = {
  x: number;
  y: number;
};

type ContextMenuPointerContextValue = {
  openAtPointerOrigin: (origin: PointerOrigin) => void;
  pointerOrigin: PointerOrigin | null;
  setPointerOrigin: React.Dispatch<React.SetStateAction<PointerOrigin | null>>;
};

type LongPressSession = {
  currentTarget: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
};

type SwipeSession = {
  currentTarget: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  locked: boolean;
};

type TouchContextMenuMode = "long-press" | "swipe-left" | "none";

const ContextMenuPointerContext = React.createContext<ContextMenuPointerContextValue | null>(null);
const LONG_PRESS_CONTEXT_MENU_DELAY_MS = 520;
const LONG_PRESS_MOVE_TOLERANCE_PX = 14;
const LONG_PRESS_CLICK_SUPPRESSION_MS = 400;
const SWIPE_CONTEXT_MENU_LOCK_PX = 18;
const SWIPE_CONTEXT_MENU_COMMIT_PX = 72;
const LONG_PRESS_CONTEXT_MENU_IGNORE_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [data-allow-native-context-menu], [data-disable-touch-context-menu='true']";

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function resetSwipePreview(target: HTMLElement) {
  target.dataset.touchContextMenuSwipeState = "idle";
  target.style.setProperty("--touch-context-menu-swipe-x", "0px");
  target.style.setProperty("--touch-context-menu-swipe-progress", "0");
}

function updateSwipePreview(target: HTMLElement, offsetX: number) {
  target.dataset.touchContextMenuSwipeState = "dragging";
  target.style.setProperty("--touch-context-menu-swipe-x", `${offsetX}px`);
  target.style.setProperty(
    "--touch-context-menu-swipe-progress",
    `${Math.min(Math.abs(offsetX) / SWIPE_CONTEXT_MENU_COMMIT_PX, 1)}`,
  );
}

function assignRef<T>(ref: React.ForwardedRef<T>, value: T) {
  if (typeof ref === "function") {
    ref(value);
    return;
  }

  if (ref) {
    ref.current = value;
  }
}

function dispatchSyntheticContextMenu(target: HTMLElement, origin: PointerOrigin) {
  if (typeof window === "undefined") {
    return false;
  }

  const syntheticEvent = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    button: 2,
    buttons: 2,
    clientX: origin.x,
    clientY: origin.y,
  });

  return target.dispatchEvent(syntheticEvent) === false;
}

const ContextMenu = ({
  children,
  onOpenChange,
  ...props
}: React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Root>) => {
  const [open, setOpen] = React.useState(false);
  const [pointerOrigin, setPointerOrigin] = React.useState<PointerOrigin | null>(null);
  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }, [onOpenChange]);
  const openAtPointerOrigin = React.useCallback((origin: PointerOrigin) => {
    setPointerOrigin(origin);
    handleOpenChange(true);
  }, [handleOpenChange]);

  return (
    <ContextMenuPointerContext.Provider value={{ openAtPointerOrigin, pointerOrigin, setPointerOrigin }}>
      <ContextMenuPrimitive.Root open={open} onOpenChange={handleOpenChange} {...props}>{children}</ContextMenuPrimitive.Root>
    </ContextMenuPointerContext.Provider>
  );
};

ContextMenu.displayName = "ContextMenu";

const ContextMenuTrigger = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Trigger> & {
    touchMenuMode?: TouchContextMenuMode;
    onTouchSwipeLeft?: () => void;
  }
>(({
  onClick,
  onClickCapture,
  onContextMenuCapture,
  onPointerCancel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onTouchSwipeLeft,
  touchMenuMode = "long-press",
  ...props
}, ref) => {
  const pointerContext = React.useContext(ContextMenuPointerContext);
  const longPressTimerRef = React.useRef<number | null>(null);
  const longPressSessionRef = React.useRef<LongPressSession | null>(null);
  const swipeSessionRef = React.useRef<SwipeSession | null>(null);
  const suppressClickUntilRef = React.useRef(0);
  const suppressedClickCleanupRef = React.useRef<(() => void) | null>(null);

  const clearSuppressedClick = React.useCallback(() => {
    suppressedClickCleanupRef.current?.();
    suppressedClickCleanupRef.current = null;
  }, []);

  const clearLongPress = React.useCallback(() => {
    if (longPressTimerRef.current != null && typeof window !== "undefined") {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = null;
    longPressSessionRef.current = null;
  }, []);

  const clearSwipe = React.useCallback(() => {
    const session = swipeSessionRef.current;
    if (
      session &&
      typeof session.currentTarget.hasPointerCapture === "function" &&
      session.currentTarget.hasPointerCapture(session.pointerId)
    ) {
      session.currentTarget.releasePointerCapture(session.pointerId);
    }
    if (session) {
      resetSwipePreview(session.currentTarget);
    }
    swipeSessionRef.current = null;
  }, []);

  const suppressNextClick = React.useCallback((currentTarget: HTMLElement) => {
    suppressClickUntilRef.current = Date.now() + LONG_PRESS_CLICK_SUPPRESSION_MS;
    clearSuppressedClick();
    const handleSuppressedClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      clearSuppressedClick();
    };
    currentTarget.addEventListener("click", handleSuppressedClick, true);
    suppressedClickCleanupRef.current = () => {
      currentTarget.removeEventListener("click", handleSuppressedClick, true);
    };
  }, [clearSuppressedClick]);

  const openTouchMenu = React.useCallback((currentTarget: HTMLElement, origin: PointerOrigin) => {
    pointerContext?.setPointerOrigin(origin);
    const handledByNativeContextPath = dispatchSyntheticContextMenu(currentTarget, origin);
    if (!handledByNativeContextPath) {
      pointerContext?.openAtPointerOrigin(origin);
    }
    suppressNextClick(currentTarget);
    triggerHaptic("selection");
  }, [pointerContext, suppressNextClick]);

  React.useEffect(() => () => {
    clearLongPress();
    clearSwipe();
    clearSuppressedClick();
  }, [clearLongPress, clearSwipe, clearSuppressedClick]);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return undefined;
    }

    const cancelLongPress = () => {
      clearLongPress();
      clearSwipe();
    };

    window.addEventListener("blur", cancelLongPress);
    window.addEventListener("scroll", cancelLongPress, true);
    document.addEventListener("visibilitychange", cancelLongPress);

    return () => {
      window.removeEventListener("blur", cancelLongPress);
      window.removeEventListener("scroll", cancelLongPress, true);
      document.removeEventListener("visibilitychange", cancelLongPress);
    };
  }, [clearLongPress, clearSwipe]);

  const scheduleLongPressContextMenu = React.useCallback((
    currentTarget: HTMLElement,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => {
    if (typeof window === "undefined") return;

    clearLongPress();
    longPressSessionRef.current = {
      currentTarget,
      pointerId,
      startX: clientX,
      startY: clientY,
    };

    longPressTimerRef.current = window.setTimeout(() => {
      const session = longPressSessionRef.current;
      longPressTimerRef.current = null;
      longPressSessionRef.current = null;
      if (!session) return;

      openTouchMenu(session.currentTarget, { x: session.startX, y: session.startY });
    }, LONG_PRESS_CONTEXT_MENU_DELAY_MS);
  }, [clearLongPress, openTouchMenu]);

  const startSwipeContextMenu = React.useCallback((
    currentTarget: HTMLElement,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => {
    clearSwipe();
    swipeSessionRef.current = {
      currentTarget,
      pointerId,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      locked: false,
    };
    resetSwipePreview(currentTarget);
  }, [clearSwipe]);

  return (
    <ContextMenuPrimitive.Trigger
      ref={ref}
      data-touch-context-menu-trigger="true"
      data-touch-context-menu-mode={touchMenuMode}
      onClick={(event) => {
        if (suppressClickUntilRef.current > Date.now()) {
          event.preventDefault();
          event.stopPropagation();
          suppressClickUntilRef.current = 0;
          return;
        }
        onClick?.(event);
      }}
      onClickCapture={(event) => {
        if (suppressClickUntilRef.current > Date.now()) {
          event.preventDefault();
          event.stopPropagation();
          suppressClickUntilRef.current = 0;
          return;
        }
        onClickCapture?.(event);
      }}
      onContextMenuCapture={(event) => {
        pointerContext?.setPointerOrigin({ x: event.clientX, y: event.clientY });
        onContextMenuCapture?.(event);
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (event.defaultPrevented || event.pointerType !== "touch") return;
        if (
          event.target instanceof Element &&
          event.target.closest(LONG_PRESS_CONTEXT_MENU_IGNORE_SELECTOR)
        ) {
          return;
        }

        if (touchMenuMode === "long-press") {
          scheduleLongPressContextMenu(event.currentTarget, event.pointerId, event.clientX, event.clientY);
          return;
        }

        if (touchMenuMode === "swipe-left") {
          scheduleLongPressContextMenu(event.currentTarget, event.pointerId, event.clientX, event.clientY);
          startSwipeContextMenu(event.currentTarget, event.pointerId, event.clientX, event.clientY);
        }
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        const longPressSession = longPressSessionRef.current;
        if (longPressSession && longPressSession.pointerId === event.pointerId) {
          const deltaX = event.clientX - longPressSession.startX;
          const deltaY = event.clientY - longPressSession.startY;
          if (Math.abs(deltaX) > LONG_PRESS_MOVE_TOLERANCE_PX || Math.abs(deltaY) > LONG_PRESS_MOVE_TOLERANCE_PX) {
            clearLongPress();
          }
        }

        const swipeSession = swipeSessionRef.current;
        if (!swipeSession || swipeSession.pointerId !== event.pointerId) return;

        swipeSession.lastX = event.clientX;
        swipeSession.lastY = event.clientY;

        const deltaX = event.clientX - swipeSession.startX;
        const deltaY = event.clientY - swipeSession.startY;
        const absDeltaX = Math.abs(deltaX);
        const absDeltaY = Math.abs(deltaY);

        if (!swipeSession.locked) {
          if (absDeltaY >= SWIPE_CONTEXT_MENU_LOCK_PX && absDeltaY > absDeltaX) {
            clearSwipe();
            return;
          }

          if (absDeltaX < SWIPE_CONTEXT_MENU_LOCK_PX || absDeltaX <= absDeltaY) {
            return;
          }

          if (deltaX >= 0) {
            clearSwipe();
            return;
          }

          swipeSession.locked = true;
          if (
            typeof event.currentTarget.setPointerCapture === "function" &&
            !event.currentTarget.hasPointerCapture(event.pointerId)
          ) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }

        if (swipeSession.locked) {
          event.preventDefault();
          updateSwipePreview(
            event.currentTarget,
            clamp(deltaX, -SWIPE_CONTEXT_MENU_COMMIT_PX, 0),
          );
        }
      }}
      onPointerUp={(event) => {
        onPointerUp?.(event);
        const longPressSession = longPressSessionRef.current;
        if (longPressSession && longPressSession.pointerId === event.pointerId) {
          clearLongPress();
        }

        const swipeSession = swipeSessionRef.current;
        if (!swipeSession || swipeSession.pointerId !== event.pointerId) return;

        const deltaX = swipeSession.lastX - swipeSession.startX;
        const deltaY = swipeSession.lastY - swipeSession.startY;
        const locked = swipeSession.locked;
        const origin = { x: swipeSession.lastX, y: swipeSession.lastY };
        clearSwipe();

        if (!locked) return;
        if (Math.abs(deltaY) > Math.abs(deltaX) || deltaX > -SWIPE_CONTEXT_MENU_COMMIT_PX) {
          return;
        }

        event.preventDefault();
        if (onTouchSwipeLeft) {
          onTouchSwipeLeft();
          suppressNextClick(event.currentTarget);
          triggerHaptic("selection");
          return;
        }

        openTouchMenu(event.currentTarget, origin);
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event);
        const longPressSession = longPressSessionRef.current;
        if (longPressSession && longPressSession.pointerId === event.pointerId) {
          clearLongPress();
        }

        const swipeSession = swipeSessionRef.current;
        if (swipeSession && swipeSession.pointerId === event.pointerId) {
          clearSwipe();
        }
      }}
      {...props}
    />
  );
});

ContextMenuTrigger.displayName = ContextMenuPrimitive.Trigger.displayName;

const ContextMenuGroup = ContextMenuPrimitive.Group;

const ContextMenuPortal = ContextMenuPrimitive.Portal;

const ContextMenuSub = ContextMenuPrimitive.Sub;

const ContextMenuRadioGroup = ContextMenuPrimitive.RadioGroup;

const ContextMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.SubTrigger> & {
    inset?: boolean;
  }
>(({ className, inset, children, ...props }, ref) => (
  <ContextMenuPrimitive.SubTrigger
    ref={ref}
    className={cn(
      `${MENU_ITEM_CLASS} data-[state=open]:!text-black data-[state=open]:[&_svg]:!text-black`,
      inset && "pl-8",
      className,
    )}
    {...props}
  >
    {children}
    <ChevronRight className="ml-auto h-4 w-4" />
  </ContextMenuPrimitive.SubTrigger>
));
ContextMenuSubTrigger.displayName = ContextMenuPrimitive.SubTrigger.displayName;

const ContextMenuSubContent = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Portal>
    <ContextMenuPrimitive.SubContent
      ref={ref}
      collisionPadding={12}
      hideWhenDetached
      sticky="partial"
      updatePositionStrategy="always"
      className={cn(
        `menu-glass-content apple-context-menu-motion z-50 min-w-[8rem] overflow-hidden p-2 ${MENU_SURFACE_CLASS}`,
        className,
      )}
      {...props}
    />
  </ContextMenuPrimitive.Portal>
));
ContextMenuSubContent.displayName = ContextMenuPrimitive.SubContent.displayName;

const ContextMenuContent = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Content>
>(({ className, style, ...props }, ref) => {
  const pointerContext = React.useContext(ContextMenuPointerContext);
  const contentRef = React.useRef<React.ElementRef<typeof ContextMenuPrimitive.Content> | null>(null);
  const [motionStyle, setMotionStyle] = React.useState<React.CSSProperties>();

  React.useLayoutEffect(() => {
    const node = contentRef.current;
    const pointerOrigin = pointerContext?.pointerOrigin;

    if (!node || !pointerOrigin) {
      setMotionStyle(undefined);
      return;
    }

    const updateMotionStyle = () => {
      const rect = node.getBoundingClientRect();
      const insetX = Math.min(24, rect.width / 2);
      const insetY = Math.min(24, rect.height / 2);
      const originX = clamp(pointerOrigin.x - rect.left, insetX, rect.width - insetX);
      const originY = clamp(pointerOrigin.y - rect.top, insetY, rect.height - insetY);
      const driftX = clamp((originX - rect.width / 2) * 0.16, -18, 18);
      const driftY = clamp((originY - rect.height / 2) * 0.16, -18, 18);

      setMotionStyle({
        ["--apple-context-menu-origin" as string]: `${originX}px ${originY}px`,
        ["--apple-context-menu-shift-x" as string]: `${driftX}px`,
        ["--apple-context-menu-shift-y" as string]: `${driftY}px`,
      });
    };

    updateMotionStyle();

    const frameId = window.requestAnimationFrame(updateMotionStyle);
    return () => window.cancelAnimationFrame(frameId);
  }, [pointerContext?.pointerOrigin]);

  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        ref={(node) => {
          contentRef.current = node;
          assignRef(ref, node);
        }}
        collisionPadding={12}
        hideWhenDetached
        sticky="partial"
        updatePositionStrategy="always"
        className={cn(
          `menu-glass-content apple-context-menu-motion z-50 min-w-[8rem] overflow-hidden p-2 ${MENU_SURFACE_CLASS}`,
          className,
        )}
        style={{ ...style, ...motionStyle }}
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  );
});
ContextMenuContent.displayName = ContextMenuPrimitive.Content.displayName;

const ContextMenuItem = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Item> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <ContextMenuPrimitive.Item
    ref={ref}
    className={cn(
      MENU_ITEM_CLASS,
      inset && "pl-8",
      className,
    )}
    {...props}
  />
));
ContextMenuItem.displayName = ContextMenuPrimitive.Item.displayName;

const ContextMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
  <ContextMenuPrimitive.CheckboxItem
    ref={ref}
    className={cn(
      `${MENU_ITEM_CLASS} pl-10 pr-4`,
      className,
    )}
    checked={checked}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <ContextMenuPrimitive.ItemIndicator>
        <Check className="h-4 w-4" />
      </ContextMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </ContextMenuPrimitive.CheckboxItem>
));
ContextMenuCheckboxItem.displayName = ContextMenuPrimitive.CheckboxItem.displayName;

const ContextMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <ContextMenuPrimitive.RadioItem
    ref={ref}
    className={cn(
      `${MENU_ITEM_CLASS} pl-10 pr-4`,
      className,
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <ContextMenuPrimitive.ItemIndicator>
        <Circle className="h-2 w-2 fill-current" />
      </ContextMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </ContextMenuPrimitive.RadioItem>
));
ContextMenuRadioItem.displayName = ContextMenuPrimitive.RadioItem.displayName;

const ContextMenuLabel = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Label> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <ContextMenuPrimitive.Label
    ref={ref}
    className={cn(MENU_LABEL_CLASS, "text-foreground", inset && "pl-8", className)}
    {...props}
  />
));
ContextMenuLabel.displayName = ContextMenuPrimitive.Label.displayName;

const ContextMenuSeparator = React.forwardRef<
  React.ElementRef<typeof ContextMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof ContextMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <ContextMenuPrimitive.Separator ref={ref} className={cn(MENU_SEPARATOR_CLASS, className)} {...props} />
));
ContextMenuSeparator.displayName = ContextMenuPrimitive.Separator.displayName;

const ContextMenuShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => {
  return <span className={cn("ml-auto text-xs tracking-widest text-muted-foreground", className)} {...props} />;
};
ContextMenuShortcut.displayName = "ContextMenuShortcut";

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuRadioItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuGroup,
  ContextMenuPortal,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuRadioGroup,
};
