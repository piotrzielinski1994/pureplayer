import { formatForDisplay } from "@tanstack/hotkeys";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type SettingsStore,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import {
  SHORTCUT_ACTIONS,
  type ShortcutOverrides,
} from "@/lib/shortcuts/registry";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { settingsRoute } from "@/routes/settings";

const navigateSpy = vi.fn();
vi.mock("@tanstack/react-router", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigateSpy,
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

const HELP =
  "Press Add and type a combination to bind it; an action can have several. Remove the × on a binding to drop it (removing the last one disables the action). Escape cancels recording, so it cannot be assigned.";

function renderSettings(overrides: ShortcutOverrides = {}) {
  const seeded: Settings = { ...DEFAULT_SETTINGS, shortcuts: overrides };
  const inner = createInMemorySettingsStore(seeded);
  const saveSpy = vi.fn(inner.save);
  const store: SettingsStore = { load: inner.load, save: saveSpy };
  const SettingsComponent = settingsRoute.options.component!;

  render(
    <HotkeysProvider>
      <SettingsProvider store={store}>
        <ThemeProvider>
          <SettingsComponent />
        </ThemeProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );

  return { saveSpy };
}

const lastSavedShortcuts = (saveSpy: ReturnType<typeof vi.fn>) =>
  (saveSpy.mock.calls.at(-1)![0] as Settings).shortcuts;

const chipName = (hotkey: string, action: string) =>
  `Edit ${formatForDisplay(hotkey)} for ${action}`;

const chipsOf = (action: string) =>
  screen
    .queryAllByRole("button", { name: /^Edit .+ for .+$/ })
    .filter((button) =>
      button.getAttribute("aria-label")?.endsWith(` for ${action}`),
    );

const addButton = (action: string) =>
  screen.findByRole("button", { name: `Add shortcut for ${action}` });

describe("settings page shortcuts (R10)", { timeout: 15_000 }, () => {
  beforeEach(() => navigateSpy.mockClear());

  // behavior: AC-001 / TC-004
  it("should show an Add button for every registry action and the multi-binding help if Settings renders", async () => {
    renderSettings();

    for (const action of SHORTCUT_ACTIONS) {
      expect(await addButton(action.name)).toBeInTheDocument();
    }
    expect(screen.getByText(HELP)).toBeInTheDocument();
  });

  // behavior: AC-004 / TC-004
  it("should show one chip per binding in list order if an action has several bindings", async () => {
    renderSettings({ "toggle-play": ["Space", "Mod+P"] });

    await addButton("Play / pause");

    expect(
      chipsOf("Play / pause").map((b) => b.getAttribute("aria-label")),
    ).toEqual([
      chipName("Space", "Play / pause"),
      chipName("Mod+P", "Play / pause"),
    ]);
    expect(
      screen.getByRole("button", {
        name: `Remove ${formatForDisplay("Space")} from Play / pause`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `Remove ${formatForDisplay("Mod+P")} from Play / pause`,
      }),
    ).toBeInTheDocument();
  });

  // behavior: AC-004 / TC-004
  it("should show (disabled) and no chip if an action has no binding", async () => {
    renderSettings({ "toggle-play": [] });

    await addButton("Play / pause");

    expect(screen.getByText("(disabled)")).toBeInTheDocument();
    expect(chipsOf("Play / pause")).toEqual([]);
  });

  // behavior: AC-005 / TC-005
  it("should persist the appended binding if Add records a free combo", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings({ "toggle-play": ["Space"] });

    await user.click(await addButton("Play / pause"));
    await user.keyboard("{Control>}y{/Control}");

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(lastSavedShortcuts(saveSpy)["toggle-play"]).toEqual([
        "Space",
        "Mod+Y",
      ]);
    });
  });

  // behavior: AC-006 / TC-006
  it("should replace the clicked binding in place if a chip records a free combo", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings({
      "toggle-sidebar": ["Mod+B", "Mod+G"],
    });

    await user.click(
      await screen.findByRole("button", {
        name: chipName("Mod+B", "Toggle sidebar"),
      }),
    );
    await user.keyboard("{Control>}y{/Control}");

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(lastSavedShortcuts(saveSpy)["toggle-sidebar"]).toEqual([
        "Mod+Y",
        "Mod+G",
      ]);
    });
  });

  // behavior: AC-004 / AC-009 / TC-007
  it("should persist an empty list and show (disabled) with Reset if the last binding is removed", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await user.click(
      await screen.findByRole("button", {
        name: `Remove ${formatForDisplay("Mod+B")} from Toggle sidebar`,
      }),
    );

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(lastSavedShortcuts(saveSpy)["toggle-sidebar"]).toEqual([]);
    });
    expect(await screen.findByText("(disabled)")).toBeInTheDocument();
    expect(chipsOf("Toggle sidebar")).toEqual([]);
    expect(
      screen.getByRole("button", { name: "Reset Toggle sidebar" }),
    ).toBeInTheDocument();
  });

  // behavior: AC-007 / TC-008
  it("should name the owning action and persist nothing if a combo another action holds is recorded", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await user.click(await addButton("Toggle transport bar"));
    await user.keyboard("{Control>}b{/Control}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Toggle sidebar already uses that shortcut",
    );
    expect(saveSpy).not.toHaveBeenCalled();
  });

  // behavior: AC-007 / TC-008
  it("should raise no alert if the action records a combo it already holds", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(await addButton("Toggle sidebar"));
    await user.keyboard("{Control>}b{/Control}");

    expect(await addButton("Toggle sidebar")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  // behavior: AC-008 / TC-009
  it("should cancel recording, persist nothing and stay on Settings if Escape is pressed while recording", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings();

    await user.click(await addButton("Play / pause"));
    await user.keyboard("{Escape}");

    expect(await addButton("Play / pause")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: chipName("Space", "Play / pause") }),
    ).toBeInTheDocument();
    expect(saveSpy).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  // behavior: AC-009 / TC-010
  it("should drop the override and show the default chip again if Reset is clicked", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderSettings({ "toggle-play": ["Mod+P"] });

    await user.click(
      await screen.findByRole("button", { name: "Reset Play / pause" }),
    );

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(lastSavedShortcuts(saveSpy)).not.toHaveProperty("toggle-play");
    });
    expect(
      await screen.findByRole("button", {
        name: chipName("Space", "Play / pause"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset Toggle sidebar" }),
    ).not.toBeInTheDocument();
  });
});
