import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AppProviders } from "@/app/providers";
import { rootRoute } from "@/routes/__root";
import { indexRoute } from "@/routes/index";
import { settingsRoute } from "@/routes/settings";

// No Tauri host under jsdom: every IPC call rejects, as a real invoke returns a
// Promise and the wrappers (e.g. takePendingOpenPaths) chain .catch on it.
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(() => Promise.reject(new Error("no Tauri host"))),
  isTauri: () => false,
}));

function renderApp(initialPath = "/") {
  const routeTree = rootRoute.addChildren([indexRoute, settingsRoute]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });

  const result = render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...result, router };
}

describe("app shell", () => {
  // AC-001, AC-002, TC-001 — behavior: the player workspace renders at the home route
  it("should render the player workspace at the home route on launch", async () => {
    renderApp("/");

    expect(
      await screen.findByRole("list", { name: /playlist/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: /media viewport/i }),
    ).toBeInTheDocument();
  });

  // behavior: Mod+K opens the command palette from the home route
  it("should open the command palette when Mod+K is pressed", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await screen.findByRole("list", { name: /playlist/i });

    await user.keyboard("{Control>}k{/Control}");

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("should render a not-found view for an unknown route", async () => {
    renderApp("/this-route-does-not-exist");

    expect(await screen.findByText(/404/i)).toBeInTheDocument();
    expect(screen.getByText(/does not exist/i)).toBeInTheDocument();
  });
});
