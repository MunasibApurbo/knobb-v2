import { render, screen } from "@testing-library/react";

import { ArtistGridArtistCard } from "@/components/artist-grid/ArtistGridArtistCard";

vi.mock("framer-motion", () => ({
  motion: {
    button: ({
      children,
      whileHover,
      whileTap: _whileTap,
      transition: _transition,
      ...props
    }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
      whileHover?: unknown;
      whileTap?: unknown;
      transition?: unknown;
    }) => (
      <button type="button" data-has-while-hover={whileHover !== undefined ? "true" : "false"} {...props}>
        {children}
      </button>
    ),
  },
}));

vi.mock("@/components/media-card", () => ({
  MediaCardShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  MediaCardArtworkBackdrop: () => null,
  MEDIA_CARD_ACTION_ICON_CLASS: "media-card-action-icon",
  MEDIA_CARD_ARTWORK_CLASS: "media-card-artwork",
  MEDIA_CARD_BODY_CLASS: "media-card-body",
  MEDIA_CARD_FAVORITE_BUTTON_CLASS: "media-card-favorite-button",
  MEDIA_CARD_META_CLASS: "media-card-meta",
  MEDIA_CARD_PLAY_BUTTON_CLASS: "media-card-play-button",
  MEDIA_CARD_TITLE_CLASS: "media-card-title",
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: true,
    websiteMode: "roundish",
  }),
}));

vi.mock("@/lib/ui/motion", () => ({
  getControlHover: () => ({ scale: 1.04 }),
  getControlTap: () => undefined,
  getMotionProfile: () => ({
    spring: {
      control: undefined,
    },
  }),
}));

describe("ArtistGridArtistCard", () => {
  it("restores artist-grid card action hover motion", () => {
    render(
      <ArtistGridArtistCard
        artist={{
          name: "Example Artist",
          cleanName: "Example Artist",
          credit: "ArtistGrid archive",
          imageUrl: "/artist.jpg",
          url: "https://docs.google.com/spreadsheets/d/example/edit",
          sheetId: "sheet-1",
          isAlt: false,
          isLinkWorking: true,
          isUpdated: true,
          isStarred: false,
          imageFilename: "artist.jpg",
        }}
        onOpenPrimary={vi.fn()}
        onOpenSheet={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /open example artist archive/i })).toHaveAttribute("data-has-while-hover", "true");
    expect(screen.getByRole("button", { name: /open example artist sheet/i })).toHaveAttribute("data-has-while-hover", "true");
  });
});
