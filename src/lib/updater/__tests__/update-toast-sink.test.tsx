import type { UpdateController, UpdateInfo } from "@pziel/pureui";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { rootRoute } from "@/routes/__root";
import { indexRoute } from "@/routes/index";
import { settingsRoute } from "@/routes/settings";

// F1 Part B (pureplayer): the startup update checker and the Settings Updates
// section drive the shared pureui sonner `Toaster` mounted once by AppProviders.
// The controller is the injected env seam (a hand-written fake), not the SUT.
const env = vi.hoisted(() => ({
  controller: null as UpdateController | null,
}));

vi.mock("@/lib/updater/update-controller-for-env", () => ({
  createUpdateControllerForEnv: () => env.controller,
}));

// The player renders the Viewport, which reaches the Tauri IPC boundary; mock
// the seam (not the components) so the real player can mount under jsdom.
vi.mock("@/lib/tauri", () => ({
  takePendingOpenPaths: vi.fn(() => Promise.resolve([])),
  watchOpenPaths: vi.fn(() => Promise.resolve(() => {})),
  watchAudioReady: vi.fn(() => Promise.resolve(() => {})),
  logPlayback: vi.fn(() => Promise.resolve()),
  prepareMediaUrl: (path: string) =>
    Promise.resolve({ url: `asset://localhost${path}`, durationSec: null }),
  openMediaFiles: vi.fn(() => Promise.resolve([])),
  toggleFullscreen: vi.fn(() => Promise.resolve()),
  watchFullscreen: vi.fn(() => Promise.resolve(() => {})),
  watchWindowFocus: vi.fn(() => Promise.resolve(() => {})),
  focusWebview: vi.fn(() => Promise.resolve()),
  expandDroppedPaths: vi.fn(() => Promise.resolve([])),
  watchFileDrop: vi.fn(() => Promise.resolve(() => {})),
  setMiniWindow: vi.fn(() => Promise.resolve()),
  quitApp: vi.fn(() => Promise.resolve()),
  seekMediaUrl: vi.fn(() => Promise.resolve("")),
}));

function stubMatchMedia() {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;
}

function fakeUpdate(overrides: Partial<UpdateInfo> = {}): UpdateInfo {
  return {
    version: "0.3.0",
    downloadAndInstall: () => new Promise<void>(() => {}),
    relaunch: () => Promise.resolve(),
    ...overrides,
  };
}

const toasters = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      'section[aria-label^="Notifications"]',
    ),
  );

async function findToaster(): Promise<HTMLElement> {
  await waitFor(() => expect(toasters()).toHaveLength(1));
  return toasters()[0];
}

function renderProviders() {
  return render(
    <AppProviders>
      <div />
    </AppProviders>,
  );
}

function renderApp(path: "/" | "/settings") {
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, settingsRoute]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

beforeEach(() => {
  stubMatchMedia();
});

afterEach(() => {
  vi.useRealTimers();
  env.controller = null;
});

describe("pureplayer update toast via the shared Toaster", () => {
  // behavior: TC-017 / AC-011, AC-015
  it("should show the update toast in the shared toaster and swap Update now for download progress if Update now is clicked", async () => {
    env.controller = { check: () => Promise.resolve(fakeUpdate()) };
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderProviders();

    const toaster = await findToaster();
    expect(
      await within(toaster).findByText("Update available: 0.3.0"),
    ).toBeInTheDocument();

    await user.click(
      within(toaster).getByRole("button", { name: "Update now" }),
    );

    expect(
      await within(toaster).findByText("Downloading… 0%"),
    ).toBeInTheDocument();
    expect(
      within(toaster).queryByRole("button", { name: "Update now" }),
    ).not.toBeInTheDocument();
  });

  // behavior: TC-019 / AC-015
  it("should keep the Update failed toast past the auto-dismiss window if the download fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    env.controller = {
      check: () =>
        Promise.resolve(
          fakeUpdate({
            downloadAndInstall: () => Promise.reject(new Error("network down")),
          }),
        ),
    };
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime,
      pointerEventsCheck: 0,
    });
    renderProviders();

    const toaster = await findToaster();
    await user.click(
      await within(toaster).findByRole("button", { name: "Update now" }),
    );
    expect(
      await within(toaster).findByText("Update failed"),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(within(toaster).getByText("Update failed")).toBeInTheDocument();
  });

  // behavior: TC-018 / AC-011
  it("should show the update toast while Settings is open if a manual check finds an update", async () => {
    let calls = 0;
    env.controller = {
      check: () => {
        calls += 1;
        return Promise.resolve(calls === 1 ? null : fakeUpdate());
      },
    };
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderApp("/settings");

    await screen.findByRole("heading", { name: "Settings" });
    await user.click(
      await screen.findByRole("button", { name: "Check for updates" }),
    );

    const toaster = await findToaster();
    expect(
      await within(toaster).findByText("Update available: 0.3.0"),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
  });

  // behavior: TC-023 / AC-011
  it("should mount exactly one notifications toaster if the app root renders over the player and Settings", async () => {
    env.controller = { check: () => Promise.resolve(null) };
    const router = renderApp("/");

    await screen.findByLabelText("Media viewport");
    await findToaster();

    await act(async () => {
      await router.navigate({ to: "/settings" });
    });
    await screen.findByRole("heading", { name: "Settings" });

    expect(toasters()).toHaveLength(1);
  });
});
