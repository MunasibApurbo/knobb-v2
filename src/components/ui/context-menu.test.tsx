import { act, render, screen } from "@testing-library/react";

const hapticMocks = vi.hoisted(() => ({
  triggerHaptic: vi.fn(),
}));

vi.mock("@/lib/ui/haptics", () => ({
  triggerHaptic: hapticMocks.triggerHaptic,
}));

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

function renderTouchContextMenu(props?: {
  onClick?: () => void;
  onOpenChange?: (open: boolean) => void;
  onTouchSwipeLeft?: () => void;
  touchMenuMode?: "long-press" | "swipe-left" | "none";
}) {
  return render(
    <ContextMenu onOpenChange={props?.onOpenChange}>
      <ContextMenuTrigger
        asChild
        touchMenuMode={props?.touchMenuMode}
        onTouchSwipeLeft={props?.onTouchSwipeLeft}
      >
        <button
          type="button"
          onClick={props?.onClick}
        >
          Open menu
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem>Action</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>,
  );
}

function dispatchTouchPointer(
  target: HTMLElement,
  type: string,
  init: { clientX: number; clientY: number; pointerId: number },
) {
  const event = new Event(type, {
    bubbles: true,
    cancelable: true,
  }) as Event & {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: string;
  };

  Object.defineProperties(event, {
    clientX: { configurable: true, value: init.clientX },
    clientY: { configurable: true, value: init.clientY },
    pointerId: { configurable: true, value: init.pointerId },
    pointerType: { configurable: true, value: "touch" },
  });

  target.dispatchEvent(event);
}

describe("ContextMenuTrigger touch interactions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    hapticMocks.triggerHaptic.mockReset();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("opens the context menu on long press and mirrors right click semantics", () => {
    const onOpenChange = vi.fn();
    renderTouchContextMenu({ onOpenChange });

    const trigger = screen.getByRole("button", { name: "Open menu" });

    act(() => {
      dispatchTouchPointer(trigger, "pointerdown", {
        pointerId: 1,
        clientX: 48,
        clientY: 72,
      });
    });

    act(() => {
      vi.advanceTimersByTime(521);
    });

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(hapticMocks.triggerHaptic).toHaveBeenCalledWith("selection");
    expect(screen.getByText("Action")).toBeInTheDocument();
  });

  it("cancels the long press menu when the finger moves too far", () => {
    const onOpenChange = vi.fn();
    renderTouchContextMenu({ onOpenChange });

    const trigger = screen.getByRole("button", { name: "Open menu" });

    act(() => {
      dispatchTouchPointer(trigger, "pointerdown", {
        pointerId: 2,
        clientX: 48,
        clientY: 72,
      });
      dispatchTouchPointer(trigger, "pointermove", {
        pointerId: 2,
        clientX: 82,
        clientY: 72,
      });
    });

    act(() => {
      vi.advanceTimersByTime(521);
    });

    expect(onOpenChange).not.toHaveBeenCalledWith(true);
    expect(hapticMocks.triggerHaptic).not.toHaveBeenCalled();
    expect(screen.queryByText("Action")).not.toBeInTheDocument();
  });

  it("suppresses the follow-up click after a long press opens the menu", () => {
    const onClick = vi.fn();
    renderTouchContextMenu({ onClick });

    const trigger = screen.getByRole("button", { name: "Open menu" });

    act(() => {
      dispatchTouchPointer(trigger, "pointerdown", {
        pointerId: 3,
        clientX: 40,
        clientY: 64,
      });
    });

    act(() => {
      vi.advanceTimersByTime(521);
    });

    const clickEvent = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    const dispatchResult = trigger.dispatchEvent(clickEvent);

    expect(onClick).not.toHaveBeenCalled();
    expect(dispatchResult).toBe(false);
  });

  it("still opens the context menu on long press while swipe mode is enabled", () => {
    const onOpenChange = vi.fn();
    renderTouchContextMenu({ onOpenChange, touchMenuMode: "swipe-left" });

    const trigger = screen.getByRole("button", { name: "Open menu" });

    act(() => {
      dispatchTouchPointer(trigger, "pointerdown", {
        pointerId: 4,
        clientX: 48,
        clientY: 72,
      });
    });

    act(() => {
      vi.advanceTimersByTime(521);
    });

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(hapticMocks.triggerHaptic).toHaveBeenCalledWith("selection");
    expect(screen.getByText("Action")).toBeInTheDocument();
  });

  it("runs the left swipe action instead of opening the context menu when provided", () => {
    const onOpenChange = vi.fn();
    const onTouchSwipeLeft = vi.fn();
    renderTouchContextMenu({ onOpenChange, onTouchSwipeLeft, touchMenuMode: "swipe-left" });

    const trigger = screen.getByRole("button", { name: "Open menu" });

    act(() => {
      dispatchTouchPointer(trigger, "pointerdown", {
        pointerId: 5,
        clientX: 164,
        clientY: 84,
      });
      dispatchTouchPointer(trigger, "pointermove", {
        pointerId: 5,
        clientX: 78,
        clientY: 88,
      });
    });

    expect(trigger).toHaveAttribute("data-touch-context-menu-swipe-state", "dragging");
    expect(trigger.style.getPropertyValue("--touch-context-menu-swipe-x")).toBe("-72px");

    act(() => {
      dispatchTouchPointer(trigger, "pointerup", {
        pointerId: 5,
        clientX: 78,
        clientY: 88,
      });
    });

    expect(trigger).toHaveAttribute("data-touch-context-menu-swipe-state", "idle");
    expect(trigger.style.getPropertyValue("--touch-context-menu-swipe-x")).toBe("0px");
    expect(onTouchSwipeLeft).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalledWith(true);
    expect(hapticMocks.triggerHaptic).toHaveBeenCalledWith("selection");
    expect(screen.queryByText("Action")).not.toBeInTheDocument();
  });
});
