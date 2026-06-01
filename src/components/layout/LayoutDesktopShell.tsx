import { lazy, Suspense, type ReactNode, type RefObject } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";

import { ScrollArea } from "@/components/ui/scroll-area";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils/utils";

const DeferredAppSidebar = lazy(async () => {
  const module = await import("@/components/shell/AppSidebar");
  return { default: module.AppSidebar };
});

const DeferredRightPanel = lazy(async () => {
  const module = await import("@/components/shell/RightPanel");
  return { default: module.RightPanel };
});

interface LayoutDesktopShellProps {
  panelGroupVersion: number;
  showDesktopSidebar: boolean;
  showSidebarHandle: boolean;
  sidebarPanelRef: RefObject<ImperativePanelHandle | null>;
  rightPanelRef: RefObject<ImperativePanelHandle | null>;
  effectiveSidebarDefaultSize: number;
  collapsedSidebarSize: number;
  isCompactDesktop: boolean;
  handleSidebarCollapse: () => void;
  handleSidebarExpand: () => void;
  handleSidebarResize: (size: number, prevSize?: number) => void;
  handleSidebarDragging: (isDragging: boolean) => void;
  effectiveCenterDefaultSize: number;
  showShellTopGlow: boolean;
  scrollRef: RefObject<HTMLDivElement>;
  scrollContentRef: RefObject<HTMLElement | null>;
  content: ReactNode;
  hasBottomPlayer: boolean;
  showRightPanelHandle: boolean;
  handleRightHandleDragging: (isDragging: boolean) => void;
  effectiveRightPanelDefaultSize: number;
  rightPanelMinSize: number;
  rightPanelMaxSize: number;
  isRightPanelDragging: boolean;
  handleRightPanelCollapse: () => void;
  handleRightPanelExpand: () => void;
  handleRightPanelResize: (size: number, prevSize?: number) => void;
  shouldShowRightPanel: boolean;
  shouldRenderRightPanel: boolean;
  rightPanelMinWidth: number;
}

export function LayoutDesktopShell({
  panelGroupVersion,
  showDesktopSidebar,
  showSidebarHandle,
  sidebarPanelRef,
  rightPanelRef,
  effectiveSidebarDefaultSize,
  collapsedSidebarSize,
  isCompactDesktop,
  handleSidebarCollapse,
  handleSidebarExpand,
  handleSidebarResize,
  handleSidebarDragging,
  effectiveCenterDefaultSize,
  showShellTopGlow,
  scrollRef,
  scrollContentRef,
  content,
  hasBottomPlayer,
  showRightPanelHandle,
  handleRightHandleDragging,
  effectiveRightPanelDefaultSize,
  rightPanelMinSize,
  rightPanelMaxSize,
  isRightPanelDragging,
  handleRightPanelCollapse,
  handleRightPanelExpand,
  handleRightPanelResize,
  shouldShowRightPanel,
  shouldRenderRightPanel,
  rightPanelMinWidth,
}: LayoutDesktopShellProps) {
  return (
    <ResizablePanelGroup key={panelGroupVersion} id="app-shell-panels" direction="horizontal" className="h-full">
      {showDesktopSidebar ? (
        <>
          <ResizablePanel
            id="app-shell-sidebar"
            order={1}
            ref={sidebarPanelRef}
            defaultSize={effectiveSidebarDefaultSize}
            collapsible={true}
            collapsedSize={collapsedSidebarSize}
            minSize={collapsedSidebarSize}
            maxSize={isCompactDesktop ? 24 : 30}
            onCollapse={handleSidebarCollapse}
            onExpand={handleSidebarExpand}
            onResize={handleSidebarResize}
          >
            <div
              className="h-full overflow-hidden"
              style={{
                opacity: 1,
                transform: "translate3d(0, 0, 0)",
              }}
            >
              <Suspense fallback={null}>
                <DeferredAppSidebar />
              </Suspense>
            </div>
          </ResizablePanel>
          {showSidebarHandle ? (
            <ResizableHandle
              className="relative z-50 -mx-1.5 w-3 touch-none cursor-col-resize bg-transparent transition-colors"
              hitAreaMargins={{ fine: 5, coarse: 14 }}
              onDragging={handleSidebarDragging}
            />
          ) : null}
        </>
      ) : null}

      <ResizablePanel id="app-shell-main" order={2} defaultSize={effectiveCenterDefaultSize} minSize={40}>
        <div className="relative flex h-full min-h-0 min-w-0 flex-col">
          {showShellTopGlow ? (
            <div
              aria-hidden="true"
              className="shell-top-glow pointer-events-none absolute inset-x-0 top-0 z-20 h-24 opacity-[0.18]"
            />
          ) : null}
          <ScrollArea className="min-w-0 flex-1" ref={scrollRef} viewportProps={{ "data-main-scroll-viewport": "true" }}>
            <main
              ref={scrollContentRef}
              className={cn(
                "shell-main-content desktop-shell-main-content overflow-x-hidden",
                hasBottomPlayer ? "page-main-content" : "pb-8",
              )}
            >
              {content}
            </main>
          </ScrollArea>
        </div>
      </ResizablePanel>

      {shouldRenderRightPanel ? (
        <>
          <ResizableHandle
            className={cn(
              "relative z-50 -mx-1 w-2 touch-none cursor-col-resize bg-transparent transition-all",
              !shouldShowRightPanel && "pointer-events-none w-0 opacity-0"
            )}
            hitAreaMargins={{ fine: 5, coarse: 14 }}
            onDragging={handleRightHandleDragging}
          />
          <ResizablePanel
            id="app-shell-right-panel"
            order={3}
            ref={rightPanelRef}
            defaultSize={effectiveRightPanelDefaultSize}
            minSize={rightPanelMinSize}
            maxSize={rightPanelMaxSize}
            collapsible={true}
            collapsedSize={0}
            className={cn("overflow-hidden", isRightPanelDragging ? "" : "transition-[flex]")}
            style={isRightPanelDragging
              ? undefined
              : {
                  transitionDuration: "620ms",
                  transitionTimingFunction: shouldShowRightPanel
                    ? "cubic-bezier(0.22,1,0.36,1)"
                    : "cubic-bezier(0.4,0,0.2,1)",
                }}
            onCollapse={handleRightPanelCollapse}
            onExpand={handleRightPanelExpand}
            onResize={handleRightPanelResize}
          >
            <div
              className="h-full min-w-0 w-full"
              style={{ minWidth: `${rightPanelMinWidth}px` }}
            >
              <Suspense fallback={null}>
                <DeferredRightPanel presentation="docked" />
              </Suspense>
            </div>
          </ResizablePanel>
        </>
      ) : null}
    </ResizablePanelGroup>
  );
}
