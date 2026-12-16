import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Workspace } from "@/components/workspace/workspace";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { settingsRoute } from "@/routes/settings";
import { fixtureMedia } from "./fixtures";

// Assert navigation without standing up a full router: stub useNavigate to a spy
// and Link to a plain anchor (the real Link reads a router context that is null
// when the component is rendered standalone). Everything else is preserved.
const navigateSpy = vi.fn();
vi.mock("@tanstack/react-router", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigateSpy,
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

// The workspace renders the Viewport, which reaches the Tauri IPC boundary;
// mock the seam (not the components) so the real <video> can mount under jsdom.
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

const OPEN_SETTINGS = SHORTCUT_ACTIONS.find((a) => a.id === "open-settings")!;

describe("settings navigation", () => {
  beforeEach(() => navigateSpy.mockClear());

  // side-effect-contract: the open-settings hotkey navigates to /settings (TC-012 / AC-010)
  it("should navigate to /settings if the open-settings hotkey is pressed in the workspace", async () => {
    const user = userEvent.setup();
    render(
      <HotkeysProvider>
        <SettingsProvider store={createInMemorySettingsStore()}>
          <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-1">
            <Workspace />
          </WorkspaceProvider>
        </SettingsProvider>
      </HotkeysProvider>,
    );

    // SettingsProvider renders null until its async load resolves; wait for a
    // stable workspace affordance before firing keys (documented gotcha).
    await screen.findByRole("button", { name: /previous/i });

    // open-settings default binding is "Mod+," ; jsdom resolves Mod -> Control.
    expect(OPEN_SETTINGS.defaultHotkey).toBe("Mod+,");
    await user.keyboard("{Control>},{/Control}");

    await waitFor(() =>
      expect(navigateSpy).toHaveBeenCalledWith({ to: "/settings" }),
    );
  });

  // side-effect-contract: Escape on the settings route returns to / (TC-012 / AC-010)
  it("should navigate back to / if Escape is pressed on the settings route", async () => {
    const SettingsComponent = settingsRoute.options.component!;
    const user = userEvent.setup();
    render(
      <HotkeysProvider>
        <SettingsProvider store={createInMemorySettingsStore()}>
          <ThemeProvider>
            <SettingsComponent />
          </ThemeProvider>
        </SettingsProvider>
      </HotkeysProvider>,
    );

    // Wait for the loaded settings (the shortcuts heading) before firing keys.
    await screen.findByText(OPEN_SETTINGS.name);

    await user.keyboard("{Escape}");

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith({ to: "/" }));
  });

  // side-effect-contract: the Back button runs the same close-settings action as Escape
  it("should navigate back to / if the Back button is clicked", async () => {
    const user = userEvent.setup();
    renderSettings();
    await screen.findByText(OPEN_SETTINGS.name);

    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(navigateSpy).toHaveBeenCalledWith({ to: "/" });
  });

  // side-effect-contract: the settings page has its own palette listing "Back to workspace"
  it("should navigate back to / if 'Back to workspace' is selected in the settings palette", async () => {
    const user = userEvent.setup();
    renderSettings();
    await screen.findByText(OPEN_SETTINGS.name);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(
      await screen.findByRole("option", { name: /back to workspace/i }),
    );

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith({ to: "/" }));
  });

  // side-effect-contract: Escape closes the settings palette without leaving settings
  it("should close the settings palette but stay on settings if Escape is pressed in it", async () => {
    const user = userEvent.setup();
    renderSettings();
    await screen.findByText(OPEN_SETTINGS.name);

    await user.keyboard("{Control>}k{/Control}");
    await screen.findByPlaceholderText(/type a command/i);
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.queryByPlaceholderText(/type a command/i),
      ).not.toBeInTheDocument(),
    );
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});

function renderSettings() {
  const SettingsComponent = settingsRoute.options.component!;
  return render(
    <HotkeysProvider>
      <SettingsProvider store={createInMemorySettingsStore()}>
        <ThemeProvider>
          <SettingsComponent />
        </ThemeProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );
}
