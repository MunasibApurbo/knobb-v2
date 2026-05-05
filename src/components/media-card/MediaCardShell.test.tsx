import { fireEvent, render, screen } from "@testing-library/react";

import { MediaCardShell } from "./MediaCardShell";

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => ({
    motionEnabled: true,
    cardHoverProfile: "premium",
    lowEndDevice: false,
    strongDesktopEffects: false,
    websiteMode: "roundish",
  }),
}));

vi.mock("@/lib/ui/motion", () => ({
  getStaggerItemVariants: () => undefined,
}));

describe("MediaCardShell", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-main-scrolling");
  });

  it("suppresses hover work while the main viewport is scrolling", () => {
    const handleMouseEnter = vi.fn();

    render(
      <MediaCardShell data-testid="card" onClick={() => undefined} onMouseEnter={handleMouseEnter}>
        <div>Card</div>
      </MediaCardShell>,
    );

    const card = screen.getByTestId("card");
    document.documentElement.setAttribute("data-main-scrolling", "true");

    fireEvent.mouseEnter(card);
    fireEvent.pointerEnter(card);
    fireEvent.pointerMove(card);

    expect(handleMouseEnter).not.toHaveBeenCalled();
  });

  it("runs hover work once scrolling has stopped", () => {
    const handleMouseEnter = vi.fn();

    render(
      <MediaCardShell data-testid="card" onClick={() => undefined} onMouseEnter={handleMouseEnter}>
        <div>Card</div>
      </MediaCardShell>,
    );

    const card = screen.getByTestId("card");

    fireEvent.mouseEnter(card);

    expect(handleMouseEnter).toHaveBeenCalledTimes(1);
    expect(card).toHaveAttribute("data-card-hover-profile", "premium");
  });

  it("lets callers force a lighter hover profile", () => {
    render(
      <MediaCardShell data-testid="card" onClick={() => undefined} hoverProfile="lite">
        <div>Card</div>
      </MediaCardShell>,
    );

    expect(screen.getByTestId("card")).toHaveAttribute("data-card-hover-profile", "lite");
  });
});
