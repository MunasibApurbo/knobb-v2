import {
    type CSSProperties,
    type MouseEvent,
    type PointerEvent as ReactPointerEvent,
    useEffect,
    useRef,
    useState,
} from "react";

/* ── Transform helper ── */

export function getCarouselTransform(pageIndex: number, dragOffset = 0) {
    return `translate3d(calc(${-pageIndex * 100}% + ${dragOffset}px), 0, 0)`;
}

/* ── Types ── */

export interface CarouselApi {
    /* state */
    sectionPageIndexes: Record<string, number>;
    draggingSections: Record<string, boolean>;

    /* helpers */
    getPageCount: (itemsLength: number) => number;
    getCurrentPage: (section: string, itemsLength: number) => number;
    getSectionPages: <T>(items: T[]) => T[][];
    setSectionPage: (section: string, itemsLength: number, pageIndex: number, skipScroll?: boolean) => void;
    moveSectionPage: (section: string, itemsLength: number, direction: -1 | 1) => void;
    shouldShowPager: (section: string, itemsLength: number) => boolean;
    canViewAll: (itemsLength: number) => boolean;

    /* refs & ref setters */
    setFrameRef: (section: string) => (node: HTMLDivElement | null) => void;
    setTrackRef: (section: string) => (node: HTMLDivElement | null) => void;

    /* row style */
    rowStyle: CSSProperties;
    cardCount: number;

    /* pointer / drag handlers */
    handlePointerDown: (event: ReactPointerEvent<HTMLDivElement>, section: string, itemsLength: number) => void;
    handlePointerMove: (event: ReactPointerEvent<HTMLDivElement>, section: string, itemsLength: number) => void;
    finishDrag: (event: ReactPointerEvent<HTMLDivElement>, section: string, itemsLength: number) => void;
    cancelDrag: (section: string, currentTarget?: HTMLDivElement, pointerId?: number) => void;
    handleClickCapture: (event: MouseEvent<HTMLDivElement>, section: string) => void;

    /* track item counts (for external sync) */
    registerItemCount: (section: string, count: number) => void;
}

/* ── Hook ── */

export function useCarousel(cardCount: number): CarouselApi {
    const [sectionPageIndexes, setSectionPageIndexes] = useState<Record<string, number>>({});
    const [draggingSections, setDraggingSections] = useState<Record<string, boolean>>({});

    const frameRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const trackRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const sectionItemCountsRef = useRef<Record<string, number>>({});
    
    // Drag session state: store clientX and starting scrollLeft
    const dragSessionsRef = useRef<
        Record<string, { pointerId: number; startX: number; startScrollLeft: number; moved: boolean }>
    >({});
    
    const clickSuppressionRef = useRef<Record<string, number>>({});

    /* ── Page math ── */

    const getPageCount = (itemsLength: number) =>
        Math.max(1, Math.ceil(itemsLength / Math.max(1, cardCount)));

    const getCurrentPage = (section: string, itemsLength: number) =>
        Math.min(sectionPageIndexes[section] ?? 0, getPageCount(itemsLength) - 1);

    function getSectionPages<T>(items: T[]) {
        const pageSize = Math.max(1, cardCount);
        const pages: T[][] = [];
        for (let index = 0; index < items.length; index += pageSize) {
            pages.push(items.slice(index, index + pageSize));
        }
        return pages;
    }

    const moveSectionPage = (section: string, itemsLength: number, direction: -1 | 1) => {
        const frame = frameRefs.current[section];
        if (!frame) return;

        const scrollAmount = frame.clientWidth * 0.85;
        const maxScrollLeft = frame.scrollWidth - frame.clientWidth;
        const targetScrollLeft = Math.max(0, Math.min(maxScrollLeft, frame.scrollLeft + direction * scrollAmount));

        if (typeof frame.scrollBy === "function") {
            frame.scrollBy({ left: direction * scrollAmount, behavior: "smooth" });
        } else {
            frame.scrollLeft = targetScrollLeft;
        }

        // Derive page index from the target scroll position instead of discrete ±1 math.
        // This keeps dots accurate even after free-form scrolling to an arbitrary offset.
        const pageCount = getPageCount(itemsLength);
        const isAtMax = targetScrollLeft >= maxScrollLeft - 15;
        const nextPage = isAtMax
            ? pageCount - 1
            : Math.max(0, Math.min(pageCount - 1, Math.round(targetScrollLeft / Math.max(frame.clientWidth, 1))));

        setSectionPageIndexes((previous) => {
            if ((previous[section] ?? 0) === nextPage) return previous;
            return { ...previous, [section]: nextPage };
        });
    };

    const setSectionPage = (section: string, itemsLength: number, pageIndex: number, skipScroll?: boolean) => {
        const frame = frameRefs.current[section];
        const isDragging = !!draggingSections[section];
        if (frame && !isDragging && !skipScroll) {
            const maxScrollLeft = frame.scrollWidth - frame.clientWidth;
            const pageCount = getPageCount(itemsLength);

            let targetScrollLeft = pageIndex * frame.clientWidth;
            if (pageIndex === pageCount - 1) {
                targetScrollLeft = maxScrollLeft;
            }

            // Only scroll programmatically if the user is NOT already scrolled near the target.
            // This prevents scroll-jacking or snapping when the user is dragging/scrolling freely.
            if (Math.abs(frame.scrollLeft - targetScrollLeft) > 15) {
                if (typeof frame.scrollTo === "function") {
                    frame.scrollTo({ left: targetScrollLeft, behavior: "smooth" });
                } else {
                    frame.scrollLeft = targetScrollLeft;
                }
            }
        }
        setSectionPageIndexes((previous) => {
            const pageCount = getPageCount(itemsLength);
            const nextPage = Math.max(0, Math.min(pageCount - 1, pageIndex));
            if ((previous[section] ?? 0) === nextPage) return previous;
            return { ...previous, [section]: nextPage };
        });
    };

    const shouldShowPager = (_section: string, itemsLength: number) =>
        getPageCount(itemsLength) > 1;

    const canViewAll = (itemsLength: number) => itemsLength > cardCount;

    const rowStyle = {
        "--home-row-columns": Math.max(1, cardCount),
    } as CSSProperties;

    /* ── Ref setters ── */

    const setFrameRef =
        (section: string) =>
            (node: HTMLDivElement | null) => {
                frameRefs.current[section] = node;
            };

    const setTrackRef =
        (section: string) =>
            (node: HTMLDivElement | null) => {
                trackRefs.current[section] = node;
            };

    const registerItemCount = (section: string, count: number) => {
        sectionItemCountsRef.current[section] = count;
    };

    /* ── Drag state helpers ── */

    const setSectionDragging = (section: string, next: boolean) => {
        setDraggingSections((previous) => {
            if (!!previous[section] === next) return previous;
            if (!next && !previous[section]) return previous;
            if (!next) {
                const rest = { ...previous };
                delete rest[section];
                return rest;
            }
            return { ...previous, [section]: true };
        });
    };

    const cancelDrag = (
        section: string,
        currentTarget?: HTMLDivElement,
        pointerId?: number,
    ) => {
        const session = dragSessionsRef.current[section];
        if (!session) return;
        delete dragSessionsRef.current[section];
        
        const frame = frameRefs.current[section] || currentTarget;
        if (frame && pointerId != null && frame.hasPointerCapture(pointerId)) {
            frame.releasePointerCapture(pointerId);
        }
        setSectionDragging(section, false);
    };

    const cancelDragRef = useRef(cancelDrag);
    cancelDragRef.current = cancelDrag;

    /* ── Pointer event handlers for drag-to-scroll ── */

    const handlePointerDown = (
        event: ReactPointerEvent<HTMLDivElement>,
        section: string,
        itemsLength: number,
    ) => {
        if (getPageCount(itemsLength) <= 1) return;
        // Ignore native touch or pen pointer events so they delegate to smooth mobile hardware-accelerated swiping
        if (event.pointerType === "touch" || event.pointerType === "pen") return;
        if (event.button !== 0) return;
        
        const target = event.target as HTMLElement;
        if (
            target.closest(
                "input, textarea, select, button, a, [role='button'], [data-no-carousel-drag='true']",
            )
        )
            return;

        const frame = frameRefs.current[section] || event.currentTarget;
        if (!frame) return;

        // Capture pointer immediately to lock the drag stream and prevent text selection or HTML5 drag-and-drop
        try {
            frame.setPointerCapture(event.pointerId);
        } catch (err) {
            console.error("Failed to set pointer capture:", err);
        }

        dragSessionsRef.current[section] = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startScrollLeft: frame.scrollLeft,
            moved: false,
        };
    };

    const handlePointerMove = (
        event: ReactPointerEvent<HTMLDivElement>,
        section: string,
        itemsLength: number,
    ) => {
        const session = dragSessionsRef.current[section];
        if (!session || session.pointerId !== event.pointerId) return;

        if (event.buttons === 0) {
            cancelDrag(section, event.currentTarget, event.pointerId);
            return;
        }

        const frame = frameRefs.current[section] || event.currentTarget;
        if (!frame) return;

        const rawDelta = event.clientX - session.startX;
        if (Math.abs(rawDelta) > 5) {
            if (!session.moved) {
                session.moved = true;
                setSectionDragging(section, true);
            }
        }

        if (session.moved) {
            // Smoothly update the container scroll position
            frame.scrollLeft = session.startScrollLeft - rawDelta;
        }
    };

    const finishDrag = (
        event: ReactPointerEvent<HTMLDivElement>,
        section: string,
        itemsLength: number,
    ) => {
        const session = dragSessionsRef.current[section];
        if (!session || session.pointerId !== event.pointerId) return;

        const frame = frameRefs.current[section] || event.currentTarget;
        if (frame && frame.hasPointerCapture(event.pointerId)) {
            try {
                frame.releasePointerCapture(event.pointerId);
            } catch (err) {
                // Ignore any release capture errors
            }
        }

        delete dragSessionsRef.current[section];
        
        if (session.moved) {
            setSectionDragging(section, false);
            clickSuppressionRef.current[section] = Date.now() + 200;
        }
    };

    const handleClickCapture = (
        event: MouseEvent<HTMLDivElement>,
        section: string,
    ) => {
        const suppressUntil = clickSuppressionRef.current[section];
        if (!suppressUntil || suppressUntil < Date.now()) return;
        event.preventDefault();
        event.stopPropagation();
        delete clickSuppressionRef.current[section];
    };

    /* ── Window-level cancel on blur / visibility change ── */

    useEffect(() => {
        if (typeof window === "undefined") return;
        const cancelAll = () => {
            Object.keys(dragSessionsRef.current).forEach((section) => {
                cancelDragRef.current(section);
            });
        };
        window.addEventListener("blur", cancelAll);
        document.addEventListener("visibilitychange", cancelAll);
        return () => {
            window.removeEventListener("blur", cancelAll);
            document.removeEventListener("visibilitychange", cancelAll);
        };
    }, []);

    return {
        sectionPageIndexes,
        draggingSections,
        getPageCount,
        getCurrentPage,
        getSectionPages,
        setSectionPage,
        moveSectionPage,
        shouldShowPager,
        canViewAll,
        setFrameRef,
        setTrackRef,
        rowStyle,
        cardCount,
        handlePointerDown,
        handlePointerMove,
        finishDrag,
        cancelDrag,
        handleClickCapture,
        registerItemCount,
    };
}
