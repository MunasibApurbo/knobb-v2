import { type ReactNode, useCallback, useEffect, useRef } from "react";
import type { CarouselApi } from "@/hooks/ui/useCarousel";
import { getCarouselTransform } from "@/hooks/ui/useCarousel";

const CARD_ROW_FRAME =
    "website-mode-grid-frame home-section-grid hover-desaturate-grid home-section-carousel-frame";
const WHEEL_GESTURE_RESET_MS = 180;
const WHEEL_PAGE_THRESHOLD_PX = 42;
const WHEEL_LINE_HEIGHT_PX = 18;

function getNestedScrollableTarget(target: EventTarget | null, frame: HTMLDivElement | null) {
    if (!(target instanceof HTMLElement)) return null;

    const nestedScrollable = target.closest<HTMLElement>(
        [
            "[data-native-scroll='true']",
            "[data-radix-scroll-area-viewport]",
            ".overflow-y-auto",
            ".overflow-x-auto",
            ".overflow-auto",
            ".overscroll-contain",
        ].join(", "),
    );

    if (!nestedScrollable || nestedScrollable === frame) {
        return null;
    }

    return nestedScrollable;
}

function getWheelIntent(event: React.WheelEvent<HTMLDivElement>, frameWidth: number) {
    const dominantDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!Number.isFinite(dominantDelta) || dominantDelta === 0) {
        return 0;
    }

    if (event.deltaMode === 1) {
        return dominantDelta * WHEEL_LINE_HEIGHT_PX;
    }

    if (event.deltaMode === 2) {
        return dominantDelta * Math.max(frameWidth * 0.82, 1);
    }

    return dominantDelta;
}

function scrollFrameToPage(
    frame: HTMLDivElement,
    pageIndex: number,
    behavior: ScrollBehavior,
) {
    const nextLeft = frame.clientWidth * pageIndex;
    if (!Number.isFinite(nextLeft)) return;
    if (Math.abs(frame.scrollLeft - nextLeft) <= 1) return;
    if (typeof frame.scrollTo === "function") {
        frame.scrollTo({ left: nextLeft, behavior });
        return;
    }
    frame.scrollLeft = nextLeft;
}

export interface CarouselSectionProps<T> {
    items: T[];
    sectionKey: string;
    renderItem: (item: T, index: number) => ReactNode;
    carousel: CarouselApi;
    /** Enables native horizontal scrolling when explicitly requested by the caller. */
    scrollMode?: "auto" | "always";
    /** Number of neighboring pages to keep mounted for smoother paging. */
    overscanPages?: number;
    /** Additional class name on the frame element */
    className?: string;
    /** Children to render inside the frame wrapper (e.g. motion wrapper in Index) */
    wrapTrack?: (track: ReactNode, contentKey: string) => ReactNode;
    /** Key for AnimatePresence content swap (optional, defaults to sectionKey) */
    contentKey?: string;
}

export function CarouselSection<T>({
    items,
    sectionKey,
    renderItem,
    carousel,
    scrollMode = "auto",
    overscanPages = 1,
    className,
    wrapTrack,
    contentKey,
}: CarouselSectionProps<T>) {
    const {
        getPageCount,
        getCurrentPage,
        getSectionPages,
        handleClickCapture,
        handlePointerDown,
        handlePointerMove,
        finishDrag,
        cancelDrag,
        moveSectionPage,
        setSectionPage,
        setFrameRef,
        setTrackRef,
        draggingSections,
        rowStyle,
        cardCount,
        registerItemCount,
    } = carousel;

    // Register count for external use
    registerItemCount(sectionKey, items.length);

    const pages = getSectionPages(items);
    const pageCount = getPageCount(items.length);
    const currentPage = getCurrentPage(sectionKey, items.length);
    const isDragging = !!draggingSections[sectionKey];
    const visiblePageDistance = isDragging ? Math.max(1, overscanPages) : overscanPages;
    const nativeScrollEnabled = scrollMode === "always" && pageCount > 1;

    const frameRef = useRef<HTMLDivElement | null>(null);
    const wheelGestureRef = useRef({ accumulatedDelta: 0, lastEventTs: 0 });
    const nativeScrollReadyRef = useRef(false);
    const nativeScrollTargetRef = useRef<number | null>(null);
    const nativeScrollReleaseTimeoutRef = useRef<number | null>(null);
    const scrollCommitTimeoutRef = useRef<number | null>(null);

    const clearNativeScrollTarget = useCallback(() => {
        nativeScrollTargetRef.current = null;
        if (
            nativeScrollReleaseTimeoutRef.current != null &&
            typeof window !== "undefined"
        ) {
            window.clearTimeout(nativeScrollReleaseTimeoutRef.current);
            nativeScrollReleaseTimeoutRef.current = null;
        }
    }, []);

    const holdNativeScrollTarget = useCallback(
        (targetLeft: number, behavior: ScrollBehavior) => {
            clearNativeScrollTarget();
            nativeScrollTargetRef.current = targetLeft;
            if (typeof window === "undefined") return;
            nativeScrollReleaseTimeoutRef.current = window.setTimeout(() => {
                nativeScrollTargetRef.current = null;
                nativeScrollReleaseTimeoutRef.current = null;
            }, behavior === "smooth" ? 520 : 0);
        },
        [clearNativeScrollTarget],
    );

    const setRef = useCallback(
        (node: HTMLDivElement | null) => {
            frameRef.current = node;
            setFrameRef(sectionKey)(node);
        },
        [sectionKey, setFrameRef],
    );

    /* ── Keyboard navigation ── */
    const handleKeyDown = useCallback(
        (event: React.KeyboardEvent<HTMLDivElement>) => {
            if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveSectionPage(sectionKey, items.length, -1);
            } else if (event.key === "ArrowRight") {
                event.preventDefault();
                moveSectionPage(sectionKey, items.length, 1);
            }
        },
        [items.length, moveSectionPage, sectionKey],
    );

    const commitNativeScrollPage = useCallback(() => {
        const frame = frameRef.current;
        if (!frame) return;
        const nextPage = Math.round(frame.scrollLeft / Math.max(frame.clientWidth, 1));
        if (nextPage === getCurrentPage(sectionKey, items.length)) return;
        setSectionPage(sectionKey, items.length, nextPage);
    }, [getCurrentPage, items.length, sectionKey, setSectionPage]);

    const handleScroll = useCallback(() => {
        if (!nativeScrollEnabled || typeof window === "undefined") return;
        const frame = frameRef.current;
        if (!frame) return;
        const pendingTarget = nativeScrollTargetRef.current;
        if (pendingTarget != null) {
            if (Math.abs(frame.scrollLeft - pendingTarget) <= 1) {
                clearNativeScrollTarget();
            }
            return;
        }
        if (scrollCommitTimeoutRef.current != null) {
            window.clearTimeout(scrollCommitTimeoutRef.current);
        }
        scrollCommitTimeoutRef.current = window.setTimeout(() => {
            scrollCommitTimeoutRef.current = null;
            commitNativeScrollPage();
        }, 90);
    }, [clearNativeScrollTarget, commitNativeScrollPage, nativeScrollEnabled]);

    const handleWheel = useCallback(
        (event: React.WheelEvent<HTMLDivElement>) => {
            if (nativeScrollEnabled) return;
            if (event.ctrlKey || event.metaKey) return;
            if (pageCount <= 1) return;
            if (getNestedScrollableTarget(event.target, frameRef.current)) return;

            const frameWidth =
                frameRef.current?.clientWidth || event.currentTarget.clientWidth;
            const intent = getWheelIntent(event, frameWidth);
            if (!Number.isFinite(intent) || intent === 0) return;

            const direction = Math.sign(intent);
            if (direction === 0) return;

            const lastPage = pageCount - 1;
            const movingPastStart = direction < 0 && currentPage <= 0;
            const movingPastEnd = direction > 0 && currentPage >= lastPage;

            if (movingPastStart || movingPastEnd) {
                wheelGestureRef.current.accumulatedDelta = 0;
                return;
            }

            event.preventDefault();

            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            const shouldResetGesture =
                now - wheelGestureRef.current.lastEventTs > WHEEL_GESTURE_RESET_MS ||
                (wheelGestureRef.current.accumulatedDelta !== 0 &&
                    Math.sign(wheelGestureRef.current.accumulatedDelta) !== direction);

            if (shouldResetGesture) {
                wheelGestureRef.current.accumulatedDelta = 0;
            }

            wheelGestureRef.current.lastEventTs = now;
            wheelGestureRef.current.accumulatedDelta += intent;

            const availableSteps = direction > 0 ? lastPage - currentPage : currentPage;
            const requestedSteps = Math.floor(
                Math.abs(wheelGestureRef.current.accumulatedDelta) / WHEEL_PAGE_THRESHOLD_PX,
            );
            const stepCount = Math.min(availableSteps, requestedSteps);

            if (stepCount <= 0) return;

            wheelGestureRef.current.accumulatedDelta =
                direction *
                Math.max(
                    0,
                    Math.abs(wheelGestureRef.current.accumulatedDelta) -
                        stepCount * WHEEL_PAGE_THRESHOLD_PX,
                );
            setSectionPage(
                sectionKey,
                items.length,
                currentPage + direction * stepCount,
            );
        },
        [currentPage, items.length, nativeScrollEnabled, pageCount, sectionKey, setSectionPage],
    );

    useEffect(() => {
        if (!nativeScrollEnabled) {
            nativeScrollReadyRef.current = false;
            return;
        }

        const frame = frameRef.current;
        if (!frame) return;
        const nextLeft = frame.clientWidth * currentPage;

        if (!Number.isFinite(nextLeft)) return;

        const behavior = nativeScrollReadyRef.current ? "smooth" : "auto";
        if (Math.abs(frame.scrollLeft - nextLeft) <= 1) {
            clearNativeScrollTarget();
        } else {
            holdNativeScrollTarget(nextLeft, behavior);
        }

        scrollFrameToPage(frame, currentPage, behavior);
        nativeScrollReadyRef.current = true;
    }, [clearNativeScrollTarget, currentPage, holdNativeScrollTarget, nativeScrollEnabled]);

    useEffect(() => {
        return () => {
            if (
                scrollCommitTimeoutRef.current != null &&
                typeof window !== "undefined"
            ) {
                window.clearTimeout(scrollCommitTimeoutRef.current);
            }
            clearNativeScrollTarget();
        };
    }, [clearNativeScrollTarget]);

    const trackContent = (
        <div
            ref={setTrackRef(sectionKey)}
            className={`home-section-carousel-track ${isDragging ? "is-dragging" : ""} ${nativeScrollEnabled ? "is-touch-scroll" : ""}`}
            style={
                nativeScrollEnabled
                    ? undefined
                    : { transform: getCarouselTransform(currentPage) }
            }
        >
            {pages.map((pageItems, pageIndex) => {
                const isNearby = Math.abs(pageIndex - currentPage) <= visiblePageDistance;
                return (
                    <div
                        key={`${sectionKey}-page-${pageIndex}`}
                        className={`home-section-carousel-page ${nativeScrollEnabled ? "is-touch-scroll" : ""}`}
                    >
                        {isNearby
                            ? pageItems.map((item, itemIndex) =>
                                renderItem(item, pageIndex * cardCount + itemIndex),
                            )
                            : null}
                    </div>
                );
            })}
        </div>
    );

    const effectiveContentKey = contentKey ?? sectionKey;

    return (
        <div
            ref={setRef}
            className={`${CARD_ROW_FRAME} ${isDragging ? "is-dragging" : ""} ${nativeScrollEnabled ? "is-touch-scroll" : ""} ${className ?? ""}`}
            style={rowStyle}
            data-touch-scroll={nativeScrollEnabled ? "true" : undefined}
            data-native-scroll={nativeScrollEnabled ? "true" : undefined}
            data-native-wheel-scroll={nativeScrollEnabled ? "true" : undefined}
            tabIndex={0}
            role="region"
            aria-roledescription="carousel"
            aria-label="Content carousel"
            onKeyDown={handleKeyDown}
            onWheel={handleWheel}
            onScroll={handleScroll}
            onPointerDown={(event) => {
                if (nativeScrollEnabled) return;
                handlePointerDown(event, sectionKey, items.length);
            }}
            onPointerMove={(event) => {
                if (nativeScrollEnabled) return;
                handlePointerMove(event, sectionKey, items.length);
            }}
            onPointerUp={(event) => {
                if (nativeScrollEnabled) return;
                finishDrag(event, sectionKey, items.length);
            }}
            onPointerCancel={(event) => {
                if (nativeScrollEnabled) return;
                cancelDrag(sectionKey, event.currentTarget, event.pointerId);
            }}
            onClickCapture={(event) => {
                if (nativeScrollEnabled) return;
                handleClickCapture(event, sectionKey);
            }}
            onDragStart={(event) => event.preventDefault()}
        >
            {wrapTrack ? wrapTrack(trackContent, effectiveContentKey) : trackContent}

            {/* Page indicators (dots) */}
            {pageCount > 1 && (
                <div className="carousel-dots" aria-hidden="true">
                    {Array.from({ length: pageCount }, (_, index) => (
                        <button
                            key={`${sectionKey}-dot-${index}`}
                            type="button"
                            className={`carousel-dot ${index === currentPage ? "carousel-dot-active" : ""}`}
                            onClick={(event) => {
                                event.stopPropagation();
                                const direction = index > currentPage ? 1 : -1;
                                // Jump directly by setting page index
                                const diff = Math.abs(index - currentPage);
                                for (let step = 0; step < diff; step++) {
                                    moveSectionPage(sectionKey, items.length, direction as -1 | 1);
                                }
                            }}
                            aria-label={`Go to page ${index + 1}`}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
