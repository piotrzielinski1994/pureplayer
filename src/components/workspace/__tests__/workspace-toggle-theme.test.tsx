import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Workspace } from "@/components/workspace/workspace";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { fixtureMedia } from "./fixtures";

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

function renderWorkspace(hotkeysEnabled = true) {
  stubMatchMedia();
  const store = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    theme: { ...DEFAULT_SETTINGS.theme, mode: "light" },
  });
  return render(
    <HotkeysProvider>
      <SettingsProvider store={store}>
        <ThemeProvider>
          <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-1">
            <Workspace hotkeysEnabled={hotkeysEnabled} />
          </WorkspaceProvider>
        </ThemeProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );
}

const isDark = () => document.documentElement.classList.contains("dark");

afterEach(() => {
  document.documentElement.classList.remove("dark");
});

describe("pureplayer toggle-theme", () => {
  it("should register toggle-theme on Mod+Shift+L like purequery", () => {
    expect(
      SHORTCUT_ACTIONS.find(
        (action) => action.id === ("toggle-theme" as string),
      ),
    ).toMatchObject({
      id: "toggle-theme",
      name: "Toggle theme",
      description: "Cycle the theme: light, dark, system.",
      defaultHotkey: "Mod+Shift+L",
    });
  });

  it("should switch light to dark if Mod+Shift+L is pressed", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    expect(isDark()).toBe(false);

    await user.keyboard("{Control>}{Shift>}L{/Shift}{/Control}");

    await waitFor(() => expect(isDark()).toBe(true));
  });

  it("should not toggle if the player hotkeys are disabled", async () => {
    const user = userEvent.setup();
    renderWorkspace(false);

    await user.keyboard("{Control>}{Shift>}L{/Shift}{/Control}");

    expect(isDark()).toBe(false);
  });

  it("should switch light to dark if the palette Toggle theme command runs", async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(await screen.findByText("Toggle theme"));

    await waitFor(() => expect(isDark()).toBe(true));
  });
});
