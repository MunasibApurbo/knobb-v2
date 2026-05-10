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
  "Open Sans": "family=Open+Sans:wght@400;500;600;700;800",
  Ubuntu: "family=Ubuntu:wght@400;500;700",
  "Source Sans 3": "family=Source+Sans+3:wght@400;500;600;700;800;900",
  Kanit: "family=Kanit:wght@400;500;600;700;800",
  Lora: "family=Lora:wght@400;500;600;700",
  "IBM Plex Sans": "family=IBM+Plex+Sans:wght@400;500;600;700",
  Karla: "family=Karla:wght@400;500;600;700;800",
  "Josefin Sans": "family=Josefin+Sans:wght@400;500;600;700",
  Archivo: "family=Archivo:wght@400;500;600;700;800",
  Comfortaa: "family=Comfortaa:wght@400;500;600;700",
  Unbounded: "family=Unbounded:wght@400;500;600;700;800;900",
  Sora: "family=Sora:wght@400;500;600;700;800",
  Rubik: "family=Rubik:wght@400;500;600;700;800;900",
  Cabin: "family=Cabin:wght@400;500;600;700",
  Dosis: "family=Dosis:wght@400;500;600;700;800",
  "Public Sans": "family=Public+Sans:wght@400;500;600;700;800",
  "Be Vietnam Pro": "family=Be+Vietnam+Pro:wght@400;500;600;700;800;900",
  Urbanist: "family=Urbanist:wght@400;500;600;700;800;900",
  Afacad: "family=Afacad:wght@400;500;600;700",
  "Instrument Sans": "family=Instrument+Sans:wght@400;500;600;700",
  "Host Grotesk": "family=Host+Grotesk:wght@400;500;600;700;800",
  Onest: "family=Onest:wght@400;500;600;700;800",
  "Schibsted Grotesk": "family=Schibsted+Grotesk:wght@400;500;600;700;800",
  Figtree: "family=Figtree:wght@400;500;600;700;800;900",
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
