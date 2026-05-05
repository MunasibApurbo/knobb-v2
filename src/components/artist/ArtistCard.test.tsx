import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { ArtistCard } from "@/components/artist/ArtistCard";

const mockPlayArtist = vi.fn();

vi.mock("framer-motion", () => ({
  motion: {
    button: ({
      children,
      whileHover: _whileHover,
      whileTap: _whileTap,
      transition: _transition,
      ...props
    }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
      whileHover?: unknown;
      whileTap?: unknown;
      transition?: unknown;
    }) => (
      <button type="button" {...props}>
        {children}
      </button>
    ),
  },
}));

vi.mock("@/components/context-menu/ArtistContextMenu", () => ({
  ArtistContextMenu: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="artist-context-menu">{children}</div>
  ),
}));

vi.mock("@/components/media-card", () => ({
  MediaCardShell: ({
    children,
    className,
    hoverProfile,
  }: {
    children: React.ReactNode;
    className?: string;
    hoverProfile?: string;
  }) => (
    <div className={className} data-hover-profile={hoverProfile}>
      {children}
    </div>
  ),
  MediaCardArtworkBackdrop: () => null,
  MEDIA_CARD_ACTION_ICON_CLASS: "media-card-action-icon",
  MEDIA_CARD_ARTWORK_CLASS: "media-card-artwork",
  MEDIA_CARD_BODY_CLASS: "media-card-body",
  MEDIA_CARD_FAVORITE_BUTTON_CLASS: "media-card-favorite-button",
  MEDIA_CARD_META_CLASS: "media-card-meta",
  MEDIA_CARD_PLAY_BUTTON_CLASS: "media-card-play-button",
  MEDIA_CARD_TITLE_CLASS: "media-card-title",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "user-1" },
  }),
}));

vi.mock("@/contexts/FavoriteArtistsContext", () => ({
  useFavoriteArtists: () => ({
    isFavorite: () => false,
    toggleFavorite: vi.fn(),
  }),
}));

vi.mock("@/contexts/PlayerContext", () => ({
  usePlayerCommands: () => ({
    playArtist: mockPlayArtist,
  }),
}));

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: false,
    websiteMode: false,
  }),
}));

vi.mock("@/hooks/media/useResolvedArtistImage", () => ({
  useResolvedArtistImage: (_id: number | undefined, imageUrl: string) => imageUrl,
}));

vi.mock("@/lib/ui/motion", () => ({
  getControlHover: () => undefined,
  getControlTap: () => undefined,
  getMotionProfile: () => ({
    spring: {
      control: undefined,
    },
  }),
}));

vi.mock("@/lib/ui/mediaNavigation", () => ({
  buildArtistPath: () => "/artist/7",
}));

vi.mock("@/lib/api/musicApi", () => ({
  warmArtistPageData: vi.fn(),
}));

vi.mock("@/lib/navigation/routePreload", () => ({
  preloadRouteModule: vi.fn(),
}));

describe("ArtistCard lightweight context menu", () => {
  beforeEach(() => {
    mockPlayArtist.mockReset();
  });

  it("keeps the artist card wrapped in its context menu when lightweight", () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ArtistCard
          id={7}
          name="Emilia"
          imageUrl="/artist.jpg"
          lightweight
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("artist-context-menu")).toBeInTheDocument();
    expect(screen.getByText("Emilia")).toBeInTheDocument();
    expect(screen.getByText("Emilia").closest("[data-hover-profile]")).toHaveAttribute("data-hover-profile", "static");
  });
});
