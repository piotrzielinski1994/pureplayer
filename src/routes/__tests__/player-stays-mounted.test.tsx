import { HotkeysProvider } from "@tanstack/react-hotkeys";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProgressProvider } from "@/lib/progress/progress-context";
import { createInMemoryProgressStore } from "@/lib/progress/progress-store";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { rootRoute } from "@/routes/__root";
import { indexRoute } from "@/routes/index";
import { settingsRoute } from "@/routes/settings";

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

function renderApp() {
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, settingsRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <HotkeysProvider>
      <SettingsProvider store={createInMemorySettingsStore()}>
        <ProgressProvider store={createInMemoryProgressStore()}>
          <ThemeProvider>
            <RouterProvider router={router} />
          </ThemeProvider>
        </ProgressProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );
  return router;
}

describe("player across routes", () => {
  // ui-contract: the player is mounted once by the root layout and other routes
  // paint over it. Unmounting it while a file plays loses the picture for good:
  // the native mpv surface keeps decoding (audio included) and cannot re-attach
  // to a fresh webview tree.
  it("should keep the player mounted while settings is open", async () => {
    const router = renderApp();

    // SettingsProvider renders null until its async load resolves (documented).
    const viewport = await screen.findByLabelText("Media viewport");

    await act(async () => {
      await router.navigate({ to: "/settings" });
    });
    await screen.findByRole("heading", { name: "Settings" });
    // Same DOM node => the player was covered, never unmounted.
    expect(screen.getByLabelText("Media viewport")).toBe(viewport);

    await act(async () => {
      await router.navigate({ to: "/" });
    });
    expect(screen.queryByRole("heading", { name: "Settings" })).toBeNull();
    expect(screen.getByLabelText("Media viewport")).toBe(viewport);
  });
});
