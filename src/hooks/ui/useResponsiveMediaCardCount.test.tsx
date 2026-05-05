import { getResponsiveMediaCardColumnsForWidth } from "@/hooks/ui/useResponsiveMediaCardCount";

describe("getResponsiveMediaCardColumnsForWidth", () => {
  it("keeps tablet and snapped desktop widths from ballooning cards", () => {
    expect(getResponsiveMediaCardColumnsForWidth(519, "default")).toBe(2);
    expect(getResponsiveMediaCardColumnsForWidth(520, "default")).toBe(3);
    expect(getResponsiveMediaCardColumnsForWidth(720, "default")).toBe(4);
    expect(getResponsiveMediaCardColumnsForWidth(960, "default")).toBe(5);
    expect(getResponsiveMediaCardColumnsForWidth(1280, "default")).toBe(6);
    expect(getResponsiveMediaCardColumnsForWidth(1440, "default")).toBe(7);
  });
});
