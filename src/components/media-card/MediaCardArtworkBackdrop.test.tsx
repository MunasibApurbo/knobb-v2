import { render } from "@testing-library/react";

import { MediaCardArtworkBackdrop } from "@/components/media-card";

const motionPreferenceMocks = {
  lowEndDevice: false,
};

vi.mock("@/hooks/ui/useMotionPreferences", () => ({
  useMotionPreferences: () => motionPreferenceMocks,
}));

describe("MediaCardArtworkBackdrop", () => {
  beforeEach(() => {
    motionPreferenceMocks.lowEndDevice = false;
  });

  it("renders a blurred artwork wash when artwork is available", () => {
    const { container } = render(<MediaCardArtworkBackdrop artworkUrl="/artwork.jpg" />);

    expect(container.querySelector("img")).toHaveAttribute("src", "/artwork.jpg");
  });

  it("skips the artwork wash on low-end devices", () => {
    motionPreferenceMocks.lowEndDevice = true;

    const { container } = render(<MediaCardArtworkBackdrop artworkUrl="/artwork.jpg" />);

    expect(container.querySelector("img")).not.toBeInTheDocument();
  });
});
