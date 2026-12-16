import { HotkeysProvider } from "@tanstack/react-hotkeys";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProgressProvider } from "@/lib/progress/progress-context";
import { createInMemoryProgressStore } from "@/lib/progress/progress-store";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { rootRoute } from "@/routes/__root";
import { indexRoute } from "@/routes/index";
import { settingsRoute } from "@/routes/settings";

const tauriWindow = vi.hoisted(() => ({
  isFullscreen: vi.fn(() => Promise.resolve(false)),
  setFullscreen: vi.fn((_fullscreen: boolean) => Promise.resolve()),
  onResized: vi.fn(() => Promise.resolve(() => {})),
}));

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  isTauri: () => true,
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => tauriWindow,
}));

vi.mock("@tauri-apps/plugin-log", () => ({
  trace: vi.fn(() => Promise.resolve()),
  debug: vi.fn(() => Promise.resolve()),
  info: vi.fn(() => Promise.resolve()),
  warn: vi.fn(() => Promise.resolve()),
  error: vi.fn(() => Promise.resolve()),
  attachLogger: vi.fn(() => Promise.resolve(() => {})),
}));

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

function renderRootLayout() {
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, settingsRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    windowFullscreen: true,
  });
  render(
    <HotkeysProvider>
      <SettingsProvider store={store}>
        <ProgressProvider store={createInMemoryProgressStore()}>
          <ThemeProvider>
            <RouterProvider router={router} />
          </ThemeProvider>
        </ProgressProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );
}

describe("RootLayout window fullscreen", () => {
  // side-effect-contract: the root layout mounts the fullscreen sync with the Tauri window controller (AC-004, AC-005)
  it("should restore the saved fullscreen if the root layout mounts in a Tauri host", async () => {
    renderRootLayout();

    await waitFor(() => {
      expect(tauriWindow.setFullscreen).toHaveBeenCalledWith(true);
    });
    await waitFor(() => {
      expect(tauriWindow.onResized).toHaveBeenCalled();
    });

    expect(tauriWindow.setFullscreen).toHaveBeenCalledTimes(1);
  });
});
