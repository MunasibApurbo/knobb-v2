export const TOUCH_TABLET_MIN_SCREEN_SIDE_PX = 744;
export const TOUCH_TABLET_MAX_SCREEN_SIDE_PX = 1366;
// Safari can shave a surprising amount of usable width off portrait iPads while
// leaving the underlying screen size firmly in tablet territory.
export const TOUCH_TABLET_MIN_ACTIVE_VIEWPORT_WIDTH_PX = 540;

type TouchTabletViewportParams = {
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  touchCapable: boolean;
  hasHoverCapablePointer: boolean;
};

function readPositiveDimension(primary: number, fallback: number) {
  if (Number.isFinite(primary) && primary > 0) {
    return primary;
  }

  if (Number.isFinite(fallback) && fallback > 0) {
    return fallback;
  }

  return 0;
}

export function isTouchTabletViewport({
  viewportWidth,
  viewportHeight,
  screenWidth,
  screenHeight,
  touchCapable,
  hasHoverCapablePointer,
}: TouchTabletViewportParams) {
  if (hasHoverCapablePointer || !touchCapable) {
    return false;
  }

  const safeViewportWidth = readPositiveDimension(viewportWidth, viewportHeight);
  if (safeViewportWidth < TOUCH_TABLET_MIN_ACTIVE_VIEWPORT_WIDTH_PX) {
    return false;
  }

  const safeScreenWidth = readPositiveDimension(screenWidth, viewportWidth);
  const safeScreenHeight = readPositiveDimension(screenHeight, viewportHeight);
  const shortestScreenSide = Math.min(safeScreenWidth, safeScreenHeight);

  return (
    shortestScreenSide >= TOUCH_TABLET_MIN_SCREEN_SIDE_PX &&
    shortestScreenSide <= TOUCH_TABLET_MAX_SCREEN_SIDE_PX
  );
}
