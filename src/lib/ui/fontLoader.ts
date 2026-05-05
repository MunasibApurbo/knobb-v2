const GOOGLE_FONTS_PRECONNECT_ID = "knobb-google-fonts-preconnect";
const GOOGLE_FONTS_GSTATIC_ID = "knobb-google-fonts-gstatic";
const GOOGLE_FONT_STYLESHEET_ID = "knobb-google-fonts";

const FONT_FAMILY_TO_QUERY: Record<string, string> = {
  Outfit: "family=Outfit:wght@400;500;600;700;800",
  Inter: "family=Inter:wght@400;500;600;700;800",
  Poppins: "family=Poppins:wght@400;500;600;700;800",
  Nunito: "family=Nunito:wght@400;500;600;700;800",
  "Space Grotesk": "family=Space+Grotesk:wght@400;500;600;700",
  Roboto: "family=Roboto:wght@400;500;700",
  "JetBrains Mono": "family=JetBrains+Mono:wght@400;500;700",
  Manrope: "family=Manrope:wght@400;500;600;700;800",
  "Plus Jakarta Sans": "family=Plus+Jakarta+Sans:wght@400;500;600;700;800",
  "DM Sans": "family=DM+Sans:wght@400;500;700",
  "Work Sans": "family=Work+Sans:wght@400;500;600;700",
  "Fira Sans": "family=Fira+Sans:wght@400;500;600;700",
  Montserrat: "family=Montserrat:wght@400;500;600;700;800",
  Lato: "family=Lato:wght@400;700;900",
  Oswald: "family=Oswald:wght@400;500;600;700",
  Raleway: "family=Raleway:wght@400;500;600;700;800",
  "Playfair Display": "family=Playfair+Display:wght@400;500;600;700",
  Merriweather: "family=Merriweather:wght@400;700;900",
  Quicksand: "family=Quicksand:wght@400;500;600;700",
  Syne: "family=Syne:wght@400;500;600;700;800",
  Lexend: "family=Lexend:wght@400;500;600;700;800",
};

function getGoogleFontHref(font: string) {
  const query = FONT_FAMILY_TO_QUERY[font];
  if (!query) return null;
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

function ensureHeadLink(id: string, rel: string, href: string, crossOrigin?: "anonymous") {
  if (typeof document === "undefined" || document.getElementById(id)) {
    return;
  }

  const link = document.createElement("link");
  link.id = id;
  link.rel = rel;
  link.href = href;
  if (crossOrigin) {
    link.crossOrigin = crossOrigin;
  }
  document.head.appendChild(link);
}

export function ensureGoogleFontLoaded(font: string) {
  if (typeof document === "undefined") return;

  const href = getGoogleFontHref(font);
  if (!href) return;

  ensureHeadLink(GOOGLE_FONTS_PRECONNECT_ID, "preconnect", "https://fonts.googleapis.com");
  ensureHeadLink(GOOGLE_FONTS_GSTATIC_ID, "preconnect", "https://fonts.gstatic.com", "anonymous");

  const existing = document.getElementById(GOOGLE_FONT_STYLESHEET_ID) as HTMLLinkElement | null;
  if (existing?.href === href) return;

  if (existing) {
    existing.href = href;
    return;
  }

  const link = document.createElement("link");
  link.id = GOOGLE_FONT_STYLESHEET_ID;
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}


