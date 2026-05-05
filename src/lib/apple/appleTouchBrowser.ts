export function isAppleTouchBrowser(targetNavigator: Navigator | undefined = typeof navigator === "undefined" ? undefined : navigator) {
  if (!targetNavigator) {
    return false;
  }

  const userAgent = String(targetNavigator.userAgent || "").toLowerCase();
  const platform = String(targetNavigator.platform || "").toLowerCase();
  const maxTouchPoints = typeof targetNavigator.maxTouchPoints === "number"
    ? targetNavigator.maxTouchPoints
    : 0;

  if (/iphone|ipad|ipod/.test(userAgent)) {
    return true;
  }

  return platform === "macintel" && maxTouchPoints > 1 && /applewebkit/.test(userAgent);
}
