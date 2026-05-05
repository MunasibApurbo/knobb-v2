import { getInternalRouteDefinition } from "@/lib/navigation/internalRouteRegistry";

describe("internalRouteRegistry", () => {
  it("matches specific internal routes before their broader fallbacks", () => {
    expect(getInternalRouteDefinition("/artist/123/mix").path).toBe("/artist/:id/mix");
    expect(getInternalRouteDefinition("/artist/123").path).toBe("/artist/:id");
    expect(getInternalRouteDefinition("/browse/artistgrid/sheet-1").path).toBe("/browse/artistgrid/:sheetId");
  });

  it("preserves route guard metadata in the shared registry", () => {
    expect(getInternalRouteDefinition("/my-playlist/demo").guard).toBe("auth");
    expect(getInternalRouteDefinition("/admin").guard).toBe("admin");
    expect(getInternalRouteDefinition("/browse").guard).toBeUndefined();
  });

  it("keeps lightweight and embed routes out of the full app shell surface", () => {
    expect(getInternalRouteDefinition("/auth").surface).toBe("standalone");
    expect(getInternalRouteDefinition("/legal/privacy").surface).toBe("standalone");
    expect(getInternalRouteDefinition("/track/demo").surface).toBe("standalone");
    expect(getInternalRouteDefinition("/embed/track/demo").surface).toBe("player");
    expect(getInternalRouteDefinition("/app").surface).toBe("shell");
  });

  it("falls back to the not-found route when no match exists", () => {
    expect(getInternalRouteDefinition("/").path).toBe("*");
    expect(getInternalRouteDefinition("/does-not-exist").path).toBe("*");
  });
});
