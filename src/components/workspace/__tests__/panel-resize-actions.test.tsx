import { formatForDisplay } from "@tanstack/hotkeys";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShortcutsSection } from "@/components/settings/shortcuts-section";
import { Workspace } from "@/components/workspace/workspace";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type Settings,
  type SettingsStore,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { fixtureMedia } from "./fixtures";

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
}));

// react-resizable-panels measures the group/panels via offsetWidth/offsetHeight,
// which jsdom reports as 0 (setLayout then no-ops). A fake measured size makes the
// imperative group API work and each panel's style.flexGrow reflect its size.
let sizeDescriptors: Array<[string, PropertyDescriptor | undefined]> = [];

beforeEach(() => {
  for (const fn of Object.values(log)) {
    fn.mockReset();
  }
  sizeDescriptors = [
    [
      "offsetWidth",
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth"),
    ],
    [
      "offsetHeight",
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight"),
    ],
  ];
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get() {
      return 1000;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get() {
      return 500;
    },
  });
});

afterEach(() => {
  sizeDescriptors.forEach(([prop, descriptor]) => {
    if (descriptor) {
      Object.defineProperty(HTMLElement.prototype, prop, descriptor);
    }
  });
});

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

function spiedStore(overrides: Partial<Settings> = {}) {
  const inner = createInMemorySettingsStore({
    ...DEFAULT_SETTINGS,
    layout: { sidebar: 20, content: 80 },
    ...overrides,
  });
  const saveSpy = vi.fn(inner.save);
  const store: SettingsStore = { load: inner.load, save: saveSpy };
  return { store, saveSpy };
}

function tree(store: SettingsStore, hotkeysEnabled = true) {
  return (
    <HotkeysProvider>
      <SettingsProvider store={store}>
        <ThemeProvider>
          <WorkspaceProvider media={fixtureMedia} initialActiveMediaId="v-1">
            <Workspace hotkeysEnabled={hotkeysEnabled} />
          </WorkspaceProvider>
        </ThemeProvider>
      </SettingsProvider>
    </HotkeysProvider>
  );
}

async function renderWorkspace(
  overrides: Partial<Settings> = {},
  hotkeysEnabled = true,
) {
  stubMatchMedia();
  const { store, saveSpy } = spiedStore(overrides);
  const result = render(tree(store, hotkeysEnabled));
  await waitFor(() =>
    expect(document.getElementById("sidebar")).not.toBeNull(),
  );
  return { ...result, store, saveSpy };
}

function flexGrowOf(id: string): number {
  const el = document.getElementById(id) as HTMLElement | null;
  return Number((el?.style.flexGrow ?? "") || "NaN");
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const resizeLines = () =>
  log.info.mock.calls
    .map((call) => String(call[0]))
    .filter((line) => line.startsWith("layout: panel resize"));

const EXPAND = "{Control>}{Alt>}={/Alt}{/Control}";
const SHRINK = "{Control>}{Alt>}-{/Alt}{/Control}";
const TOGGLE_SIDEBAR = "{Control>}b{/Control}";
const TOGGLE_LOGS = "{Control>}{Shift>}J{/Shift}{/Control}";
const TOGGLE_MINI = "{Control>}{Shift>}M{/Shift}{/Control}";

const clickSidebar = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(document.getElementById("sidebar") as HTMLElement);

const logsRegion = () => screen.getByRole("region", { name: "Logs" });

async function showLogs(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard(TOGGLE_LOGS);
  await waitFor(() => expect(flexGrowOf("logs")).toBe(25));
}

describe("panel resize actions - sidebar", () => {
  // behavior: AC-002, AC-003, AC-004 / TC-003
  it("should grow the sidebar by 5% and persist it if panel-expand fires after a sidebar click", async () => {
    const user = userEvent.setup();
    const { store, unmount } = await renderWorkspace();
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));

    await clickSidebar(user);
    await user.keyboard(EXPAND);

    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
    await waitFor(async () =>
      expect((await store.load()).layout.sidebar).toBe(25),
    );

    unmount();
    render(tree(store));
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });

  // behavior: AC-003 / TC-004
  it("should clamp the sidebar to 12..40 if a step would cross a bound", async () => {
    const user = userEvent.setup();
    const first = await renderWorkspace({
      layout: { sidebar: 14, content: 86 },
    });
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(14));
    await clickSidebar(user);
    await user.keyboard(SHRINK);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(12));
    first.unmount();

    await renderWorkspace({ layout: { sidebar: 38, content: 62 } });
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(38));
    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(40));

    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(40);
    expect(flexGrowOf("content")).toBe(60);
  });

  // behavior: AC-002 / TC-005
  it("should resize the focused sidebar and not the Logs panel if the Logs panel was clicked last", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await showLogs(user);

    await user.click(logsRegion());
    screen.getByRole("button", { name: "Sort by" }).focus();
    await user.keyboard(EXPAND);

    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
    expect(flexGrowOf("logs")).toBe(25);
  });
});

describe("panel resize actions - Logs panel", () => {
  // behavior: AC-005 / TC-006
  it("should step the Logs panel by 5% within 10..70 and not persist it if the Logs panel was clicked", async () => {
    const user = userEvent.setup();
    const { store } = await renderWorkspace();
    await showLogs(user);
    const layoutBefore = (await store.load()).layout;

    await user.click(logsRegion());
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("logs")).toBe(30));
    expect(flexGrowOf("viewport")).toBe(70);

    for (let press = 0; press < 8; press += 1) {
      await user.keyboard(EXPAND);
    }
    await waitFor(() => expect(flexGrowOf("logs")).toBe(70));
    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("logs")).toBe(70);
    expect(flexGrowOf("viewport")).toBe(30);

    expect((await store.load()).layout).toEqual(layoutBefore);
  });

  // behavior: AC-005 / TC-006
  it("should stop the Logs panel at 10% if panel-shrink crosses the min", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await showLogs(user);

    await user.click(logsRegion());
    await user.keyboard(SHRINK);
    await user.keyboard(SHRINK);
    await user.keyboard(SHRINK);

    await waitFor(() => expect(flexGrowOf("logs")).toBe(10));
    await user.keyboard(SHRINK);
    await settle();
    expect(flexGrowOf("logs")).toBe(10);
    expect(flexGrowOf("viewport")).toBe(90);
  });
});

describe("panel resize actions - no target", () => {
  // side-effect-contract: AC-002, AC-010 / TC-007 (no save, no log line)
  it("should not resize, persist or log if nothing was clicked or the media viewport was clicked last", async () => {
    const user = userEvent.setup();
    const { saveSpy } = await renderWorkspace();
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));
    await settle();
    (document.activeElement as HTMLElement | null)?.blur();

    let saves = saveSpy.mock.calls.length;
    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(20);
    expect(saveSpy.mock.calls.length).toBe(saves);

    await clickSidebar(user);
    await user.click(screen.getByRole("region", { name: /media viewport/i }));
    saves = saveSpy.mock.calls.length;
    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(20);
    expect(saveSpy.mock.calls.length).toBe(saves);
    expect(resizeLines()).toEqual([]);

    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });
});

describe("panel resize actions - stale target", () => {
  // side-effect-contract: AC-006 / TC-008 (no save, no log line)
  it("should do nothing if the clicked sidebar was hidden by toggle-sidebar", async () => {
    const user = userEvent.setup();
    const { saveSpy } = await renderWorkspace();

    await clickSidebar(user);
    await user.keyboard(TOGGLE_SIDEBAR);
    await waitFor(() => expect(document.getElementById("sidebar")).toBeNull());
    await settle();
    const saves = saveSpy.mock.calls.length;

    await user.keyboard(EXPAND);
    await settle();
    expect(saveSpy.mock.calls.length).toBe(saves);
    expect(resizeLines()).toEqual([]);

    await user.keyboard(TOGGLE_SIDEBAR);
    await waitFor(() =>
      expect(document.getElementById("sidebar")).not.toBeNull(),
    );
    await waitFor(() => expect(flexGrowOf("sidebar")).toBeGreaterThan(0));
    const shown = flexGrowOf("sidebar");
    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(shown + 5));
  });

  // side-effect-contract: AC-006 / TC-008 (no save, no log line)
  it("should do nothing if the clicked Logs panel was hidden by toggle-logs", async () => {
    const user = userEvent.setup();
    const { saveSpy } = await renderWorkspace();
    await showLogs(user);

    await user.click(logsRegion());
    await user.keyboard(TOGGLE_LOGS);
    await waitFor(() => expect(document.getElementById("logs")).toBeNull());
    await settle();
    const saves = saveSpy.mock.calls.length;

    await user.keyboard(EXPAND);
    await settle();
    expect(saveSpy.mock.calls.length).toBe(saves);
    expect(flexGrowOf("sidebar")).toBe(20);
    expect(resizeLines()).toEqual([]);

    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });

  // side-effect-contract: AC-006 / TC-008 (no save, no log line)
  it("should do nothing if the clicked sidebar is behind the mini player", async () => {
    const user = userEvent.setup();
    const { store, saveSpy } = await renderWorkspace();

    await clickSidebar(user);
    await user.keyboard(TOGGLE_MINI);
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: /media viewport/i, hidden: true }),
      ).not.toBeVisible(),
    );
    await settle();
    const saves = saveSpy.mock.calls.length;

    await user.keyboard(EXPAND);
    await settle();
    expect(saveSpy.mock.calls.length).toBe(saves);
    expect((await store.load()).layout.sidebar).toBe(20);
    expect(resizeLines()).toEqual([]);

    await user.keyboard(TOGGLE_MINI);
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: /media viewport/i }),
      ).toBeVisible(),
    );
    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });
});

describe("panel resize actions - suppression", () => {
  // behavior: AC-007 / TC-009
  it("should not resize while Settings covers the player and resize once the hotkeys are enabled again", async () => {
    const user = userEvent.setup();
    const { store, rerender } = await renderWorkspace({}, false);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));

    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(20);

    rerender(tree(store, true));
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });

  // behavior: AC-007 / TC-009
  it("should not resize if focus is in the Logs search input", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await showLogs(user);

    await user.click(logsRegion());
    screen.getByPlaceholderText("level:error path:/tmp/x.mkv ...").focus();
    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("logs")).toBe(25);

    await user.click(logsRegion());
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("logs")).toBe(30));
  });

  // behavior: AC-007 / TC-010
  it("should keep bare = for zoom only and Mod+Alt+= for the panel only if both are pressed", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await waitFor(() => expect(document.querySelector("video")).not.toBeNull());
    const video = document.querySelector("video") as HTMLVideoElement;
    (document.activeElement as HTMLElement | null)?.blur();

    await user.keyboard("=");
    await waitFor(() => expect(video.style.transform).toContain("scale(1.1)"));
    expect(flexGrowOf("sidebar")).toBe(20);

    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
    expect(video.style.transform).toContain("scale(1.1)");
  });
});

describe("panel resize actions - command palette", () => {
  // behavior: AC-008 / TC-011
  it("should list both rows and grow the clicked sidebar if Expand panel runs from the palette", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));
    await clickSidebar(user);

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByPlaceholderText(/type a command/i);
    await user.type(input, "panel");
    expect(
      screen.getByRole("option", { name: /shrink panel/i }),
    ).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "expand panel");
    const row = screen.getByRole("option", { name: /expand panel/i });
    expect(
      within(row).getByText(formatForDisplay("Mod+Alt+=")),
    ).toBeInTheDocument();

    await user.keyboard("{Enter}");

    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });
});

describe("panel resize actions - rebind", () => {
  // behavior: AC-009 / TC-012
  it("should list both actions in Settings > Shortcuts if rendered", async () => {
    render(
      <HotkeysProvider>
        <SettingsProvider store={createInMemorySettingsStore()}>
          <ShortcutsSection />
        </SettingsProvider>
      </HotkeysProvider>,
    );

    expect(await screen.findByText("Expand panel")).toBeInTheDocument();
    expect(screen.getByText("Shrink panel")).toBeInTheDocument();
  });

  // behavior: AC-009 / TC-012
  it("should grow on the rebound hotkey only if panel-expand is rebound", async () => {
    const user = userEvent.setup();
    await renderWorkspace({
      shortcuts: { "panel-expand": ["Mod+Alt+ArrowUp"] },
    });
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));
    await clickSidebar(user);

    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(20);

    await user.keyboard("{Control>}{Alt>}{ArrowUp}{/Alt}{/Control}");
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
  });

  // behavior: AC-009 / TC-012
  it("should not grow if panel-expand is disabled while panel-shrink keeps its default", async () => {
    const user = userEvent.setup();
    await renderWorkspace({ shortcuts: { "panel-expand": [] } });
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));
    await clickSidebar(user);

    await user.keyboard(EXPAND);
    await settle();
    expect(flexGrowOf("sidebar")).toBe(20);

    await user.keyboard(SHRINK);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(15));
  });

  // behavior: AC-009 / TC-012
  it("should keep a panel-expand override if persisted settings are loaded", () => {
    const loaded = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "panel-expand": ["Mod+Alt+ArrowUp"], "panel-shrink": [] },
    });

    expect(loaded.shortcuts).toEqual({
      "panel-expand": ["Mod+Alt+ArrowUp"],
      "panel-shrink": [],
    });
  });
});

describe("panel resize actions - logging", () => {
  // side-effect-contract: AC-010 / TC-013 (one info line per step)
  it("should write one info line per step with the group and delta if a panel is resized", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(20));

    await clickSidebar(user);
    await user.keyboard(EXPAND);
    await waitFor(() => expect(flexGrowOf("sidebar")).toBe(25));
    expect(resizeLines()).toEqual([
      "layout: panel resize group=workspace delta=5",
    ]);

    await showLogs(user);
    await user.click(logsRegion());
    await user.keyboard(SHRINK);
    await waitFor(() => expect(flexGrowOf("logs")).toBe(20));
    expect(resizeLines()).toEqual([
      "layout: panel resize group=workspace delta=5",
      "layout: panel resize group=main delta=-5",
    ]);
  });
});
