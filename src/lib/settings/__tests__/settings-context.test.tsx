import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type SettingsStore,
  type ThemeColors,
} from "@/lib/settings/settings";
import { SettingsProvider, useSettings } from "@/lib/settings/settings-context";

const log = vi.hoisted(() => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/lib/logging/log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/logging/log")>()),
  log,
}));

const COLORS_OVERRIDE: ThemeColors = {
  light: { primary: "oklch(0.55 0.22 27)" },
  dark: {},
};

// Probe that surfaces settings state + exercises the granular savers as
// observable DOM, mirroring the requi render-under-provider convention.
function Probe() {
  const {
    settings,
    resetShortcut,
    saveVolume,
    saveMuted,
    saveSidebarHidden,
    saveLayout,
    saveRevealTransportOnHover,
    saveThemeMode,
    saveThemeColors,
    saveWindowFullscreen,
  } = useSettings();

  return (
    <div>
      <span data-testid="loaded">loaded</span>
      <span data-testid="window-fullscreen">
        {String(settings.windowFullscreen)}
      </span>
      <span data-testid="theme-primary">
        {settings.theme.colors.light.primary ?? "none"}
      </span>
      <span data-testid="toggle-play-binding">
        {settings.shortcuts["toggle-play"] ?? "none"}
      </span>
      <span data-testid="volume">{String(settings.volume)}</span>
      <span data-testid="muted">{String(settings.isMuted)}</span>
      <span data-testid="sidebar-hidden">{String(settings.sidebarHidden)}</span>
      <span data-testid="theme-mode">{settings.theme.mode}</span>
      <button type="button" onClick={() => resetShortcut("toggle-play")}>
        reset shortcut
      </button>
      <button type="button" onClick={() => saveVolume(0.5)}>
        save volume
      </button>
      <button type="button" onClick={() => saveMuted(true)}>
        save muted
      </button>
      <button type="button" onClick={() => saveSidebarHidden(true)}>
        save sidebar hidden
      </button>
      <button
        type="button"
        onClick={() => saveLayout({ sidebar: 30, content: 70 })}
      >
        save layout
      </button>
      <button type="button" onClick={() => saveRevealTransportOnHover(false)}>
        save reveal
      </button>
      <button type="button" onClick={() => saveRevealTransportOnHover(true)}>
        save reveal on
      </button>
      <button type="button" onClick={() => saveThemeMode("dark")}>
        save theme mode
      </button>
      <button type="button" onClick={() => saveThemeColors(COLORS_OVERRIDE)}>
        save theme colors
      </button>
      <button type="button" onClick={() => saveWindowFullscreen(true)}>
        save window fullscreen
      </button>
    </div>
  );
}

function spiedStore(initial?: Settings) {
  const inner = createInMemorySettingsStore(initial ?? DEFAULT_SETTINGS);
  const saveSpy = vi.fn(inner.save);
  const store: SettingsStore = { load: inner.load, save: saveSpy };
  return { store, saveSpy };
}

describe("SettingsProvider", () => {
  // behavior: provider renders nothing until the async store load resolves (UI state: Settings loading)
  it("should render null until the store load resolves, then render children", async () => {
    const { store } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    // First paint is before the load resolves, so children are absent.
    expect(screen.queryByTestId("loaded")).not.toBeInTheDocument();

    expect(await screen.findByTestId("loaded")).toBeInTheDocument();
  });
});

describe("SettingsProvider shortcut savers", () => {
  // side-effect-contract: resetShortcut removes the override and persists the removal (TC-005)
  it("should remove the override and persist it if resetShortcut is called", async () => {
    const user = userEvent.setup();
    const seeded: Settings = {
      ...DEFAULT_SETTINGS,
      shortcuts: { "toggle-play": ["Mod+P"] },
    };
    const { store, saveSpy } = spiedStore(seeded);

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    expect(await screen.findByTestId("toggle-play-binding")).toHaveTextContent(
      "Mod+P",
    );

    await user.click(screen.getByRole("button", { name: /reset shortcut/i }));

    await waitFor(() => {
      expect(screen.getByTestId("toggle-play-binding")).toHaveTextContent(
        "none",
      );
    });
    const persisted = saveSpy.mock.calls.at(-1)![0];
    expect(persisted.shortcuts).not.toHaveProperty("toggle-play");
  });
});

function ShortcutProbe() {
  const {
    settings,
    addShortcut,
    removeShortcut,
    replaceShortcut,
    resetShortcut,
  } = useSettings();
  const bindings = settings.shortcuts["toggle-sidebar"];

  return (
    <div>
      <span data-testid="binding">
        {bindings === undefined ? "none" : JSON.stringify(bindings)}
      </span>
      <button
        type="button"
        onClick={() => addShortcut("toggle-sidebar", "Mod+K")}
      >
        add
      </button>
      <button
        type="button"
        onClick={() => addShortcut("toggle-sidebar", "Mod+G")}
      >
        add second
      </button>
      <button
        type="button"
        onClick={() => addShortcut("toggle-sidebar", "not a hotkey!!")}
      >
        add invalid
      </button>
      <button
        type="button"
        onClick={() => addShortcut("toggle-sidebar", "Mod+B")}
      >
        add duplicate default
      </button>
      <button
        type="button"
        onClick={() => removeShortcut("toggle-sidebar", "Mod+K")}
      >
        remove added
      </button>
      <button
        type="button"
        onClick={() => removeShortcut("toggle-sidebar", "Mod+B")}
      >
        remove default
      </button>
      <button
        type="button"
        onClick={() => replaceShortcut("toggle-sidebar", "Mod+B", "Mod+Y")}
      >
        replace default
      </button>
      <button
        type="button"
        onClick={() => replaceShortcut("toggle-sidebar", "Mod+B", "Mod+G")}
      >
        replace default with second
      </button>
      <button
        type="button"
        onClick={() => replaceShortcut("toggle-sidebar", "Mod+X", "Mod+Y")}
      >
        replace absent
      </button>
      <button
        type="button"
        onClick={() => replaceShortcut("toggle-sidebar", "Mod+B", "bad!!")}
      >
        replace with invalid
      </button>
      <button type="button" onClick={() => resetShortcut("toggle-sidebar")}>
        reset sidebar
      </button>
    </div>
  );
}

function renderShortcutProbe(seed: Settings["shortcuts"] = {}) {
  const { store, saveSpy } = spiedStore({
    ...DEFAULT_SETTINGS,
    shortcuts: seed,
  });
  render(
    <SettingsProvider store={store}>
      <ShortcutProbe />
    </SettingsProvider>,
  );
  return { saveSpy };
}

const clickProbe = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name }));

const expectBinding = (value: string[] | "none") =>
  waitFor(() => {
    expect(screen.getByTestId("binding")).toHaveTextContent(
      value === "none" ? "none" : JSON.stringify(value),
    );
  });

const shortcutLines = () =>
  [log.trace, log.debug, log.info, log.warn, log.error]
    .flatMap((fn) => fn.mock.calls.map((call) => String(call[0])))
    .filter((line) => line.startsWith("shortcuts:"));

describe("SettingsProvider shortcut mutators (R10)", () => {
  beforeEach(() => {
    for (const fn of Object.values(log)) {
      fn.mockReset();
    }
  });

  // behavior: AC-003 / TC-001
  it("should append the binding to the effective list if addShortcut is called", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add");

    await expectBinding(["Mod+B", "Mod+K"]);
  });

  // behavior: AC-003 / TC-001
  it("should swap the old binding in place if replaceShortcut is called", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add second");
    await expectBinding(["Mod+B", "Mod+G"]);
    await clickProbe(user, "replace default");

    await expectBinding(["Mod+Y", "Mod+G"]);
  });

  // behavior: AC-003 / TC-001
  it("should drop the override if resetShortcut is called after bindings were added", async () => {
    const user = userEvent.setup();
    renderShortcutProbe({ "toggle-sidebar": ["Mod+K"] });

    await expectBinding(["Mod+K"]);
    await clickProbe(user, "add second");
    await expectBinding(["Mod+K", "Mod+G"]);
    await clickProbe(user, "reset sidebar");

    await expectBinding("none");
  });

  // behavior: AC-003 / TC-002
  it("should keep the list unchanged if addShortcut gets a binding already held", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add duplicate default");
    await clickProbe(user, "add");

    await expectBinding(["Mod+B", "Mod+K"]);
  });

  // behavior: AC-003 / TC-002
  it("should change nothing if addShortcut gets an invalid hotkey", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add invalid");
    await expectBinding("none");
    await clickProbe(user, "add");

    await expectBinding(["Mod+B", "Mod+K"]);
  });

  // behavior: AC-003 / TC-002
  it("should persist an empty list if removeShortcut drops the only binding", async () => {
    const user = userEvent.setup();
    const { saveSpy } = renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "remove default");

    await expectBinding([]);
    expect(saveSpy.mock.calls.at(-1)![0].shortcuts["toggle-sidebar"]).toEqual(
      [],
    );
  });

  // behavior: AC-003 / TC-002
  it("should change nothing if replaceShortcut gets an absent old binding", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "replace absent");
    await expectBinding("none");
    await clickProbe(user, "add");

    await expectBinding(["Mod+B", "Mod+K"]);
  });

  // behavior: AC-003 / TC-002
  it("should change nothing if replaceShortcut gets an invalid new hotkey", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "replace with invalid");
    await expectBinding("none");
    await clickProbe(user, "add");

    await expectBinding(["Mod+B", "Mod+K"]);
  });

  // behavior: AC-003 / TC-002
  it("should de-dupe the list if replaceShortcut swaps in a binding already held", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add second");
    await expectBinding(["Mod+B", "Mod+G"]);
    await clickProbe(user, "replace default with second");

    await expectBinding(["Mod+G"]);
  });

  // side-effect-contract: AC-010 / TC-003
  it("should write one shortcuts line per persisted add, remove, replace and reset", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add");
    await expectBinding(["Mod+B", "Mod+K"]);
    await clickProbe(user, "remove added");
    await expectBinding(["Mod+B"]);
    await clickProbe(user, "replace default");
    await expectBinding(["Mod+Y"]);
    await clickProbe(user, "reset sidebar");
    await expectBinding("none");

    const infoLines = log.info.mock.calls.map((call) => String(call[0]));
    for (const line of [
      "shortcuts: add action=toggle-sidebar hotkey=Mod+K",
      "shortcuts: remove action=toggle-sidebar hotkey=Mod+K",
      "shortcuts: replace action=toggle-sidebar hotkey=Mod+Y old=Mod+B",
      "shortcuts: reset action=toggle-sidebar",
    ]) {
      expect(infoLines.filter((l) => l === line)).toHaveLength(1);
    }
  });

  // side-effect-contract: AC-010 / TC-003
  it("should write no shortcuts line if add or replace gets an invalid hotkey", async () => {
    const user = userEvent.setup();
    renderShortcutProbe();

    await screen.findByTestId("binding");
    await clickProbe(user, "add invalid");
    await clickProbe(user, "replace with invalid");
    await clickProbe(user, "add");
    await expectBinding(["Mod+B", "Mod+K"]);

    expect(shortcutLines()).toEqual([
      "shortcuts: add action=toggle-sidebar hotkey=Mod+K",
    ]);
  });
});

describe("SettingsProvider playback + UI savers", () => {
  // side-effect-contract: saveVolume calls store.save with the new volume (TC-009, AC-008)
  it("should persist via store.save if saveVolume is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("volume");
    await user.click(screen.getByRole("button", { name: /save volume/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].volume).toBe(0.5);
  });

  // side-effect-contract: saveMuted calls store.save with the new mute flag (TC-009, AC-008)
  it("should persist via store.save if saveMuted is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("muted");
    await user.click(screen.getByRole("button", { name: /save muted/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].isMuted).toBe(true);
  });

  // side-effect-contract: saveLayout calls store.save with the new panel layout (AC-013)
  it("should persist via store.save if saveLayout is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("loaded");
    await user.click(screen.getByRole("button", { name: /save layout/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].layout).toEqual({
      sidebar: 30,
      content: 70,
    });
  });

  // side-effect-contract: saveRevealTransportOnHover persists the new flag (AC-014)
  it("should persist via store.save if saveRevealTransportOnHover is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("loaded");
    await user.click(screen.getByRole("button", { name: "save reveal" }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].revealTransportOnHover).toBe(false);
  });

  // side-effect-contract: turning reveal-on-hover ON also persists the transport bar as hidden,
  // because the reveal only applies while the bar is hidden (requirement 1)
  it("should persist transportHidden=true if reveal-on-hover is turned on", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore({
      ...DEFAULT_SETTINGS,
      revealTransportOnHover: false,
      transportHidden: false,
    });

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("loaded");
    await user.click(screen.getByRole("button", { name: "save reveal on" }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    const saved = saveSpy.mock.calls.at(-1)![0];
    expect(saved.revealTransportOnHover).toBe(true);
    expect(saved.transportHidden).toBe(true);
  });

  // side-effect-contract: saveSidebarHidden calls store.save with the new flag (TC-011, AC-009)
  it("should persist via store.save if saveSidebarHidden is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("sidebar-hidden");
    await user.click(
      screen.getByRole("button", { name: /save sidebar hidden/i }),
    );

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].sidebarHidden).toBe(true);
  });
});

describe("SettingsProvider theme saver", () => {
  // side-effect-contract: saveThemeMode persists theme.mode via store.save (AC-004)
  it("should persist theme.mode via store.save if saveThemeMode is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("theme-mode");
    await user.click(screen.getByRole("button", { name: /save theme mode/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].theme.mode).toBe("dark");
  });

  // side-effect-contract: saveThemeColors persists theme.colors via store.save (AC-006)
  it("should persist theme.colors via store.save if saveThemeColors is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore();

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("theme-primary");
    await user.click(
      screen.getByRole("button", { name: /save theme colors/i }),
    );

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
    expect(saveSpy.mock.calls.at(-1)![0].theme.colors).toEqual(COLORS_OVERRIDE);
  });
});

describe("SettingsProvider window fullscreen saver", () => {
  // side-effect-contract: saveWindowFullscreen persists the flag with every other field kept and writes one debug line (AC-002, TC-002)
  it("should persist windowFullscreen and keep other fields if saveWindowFullscreen is called", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = spiedStore({ ...DEFAULT_SETTINGS, volume: 0.5 });

    render(
      <SettingsProvider store={store}>
        <Probe />
      </SettingsProvider>,
    );

    await screen.findByTestId("window-fullscreen");
    await user.click(
      screen.getByRole("button", { name: "save window fullscreen" }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("window-fullscreen")).toHaveTextContent("true");
    });
    const saved = saveSpy.mock.calls.at(-1)![0];
    expect(saved.windowFullscreen).toBe(true);
    expect(saved.volume).toBe(0.5);
    expect(log.debug).toHaveBeenCalledWith("settings: window fullscreen=true");
  });
});
