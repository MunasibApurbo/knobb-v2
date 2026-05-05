import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { RequireAdmin, RequireAuth } from "@/components/auth/RequireAuth";

const requireAuthMocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  loading: false,
  isAdmin: false,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => requireAuthMocks,
}));

describe("RequireAuth", () => {
  beforeEach(() => {
    requireAuthMocks.user = null;
    requireAuthMocks.loading = false;
    requireAuthMocks.isAdmin = false;
  });

  it("renders nothing while the auth session is restoring", () => {
    requireAuthMocks.loading = true;

    const { container } = render(
      <MemoryRouter initialEntries={["/profile"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route
            path="/profile"
            element={(
              <RequireAuth>
                <div>Profile</div>
              </RequireAuth>
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("Profile")).not.toBeInTheDocument();
  });

  it("renders nothing while admin auth is still loading", () => {
    requireAuthMocks.loading = true;

    const { container } = render(
      <MemoryRouter initialEntries={["/admin"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route
            path="/admin"
            element={(
              <RequireAdmin>
                <div>Admin</div>
              </RequireAdmin>
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });
});
