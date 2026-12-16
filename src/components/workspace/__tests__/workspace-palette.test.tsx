import type { LogStream } from "@pziel/pureui";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Workspace } from "@/components/workspace/workspace";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { quitApp, toggleFullscreen } from "@/lib/tauri";
import { fixtureMedia } from "./fixtures";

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
  quitApp: vi.fn(() => Promise.resolve()),
}));

type RenderProps = Omit<
  React.ComponentProps<typeof WorkspaceProvider>,
  "children"
>;

const renderWorkspace = (
  props: RenderProps = { media: fixtureMedia },
  settings: Settings = DEFAULT_SETTINGS,
) =>
  render(
    <HotkeysProvider>
      <SettingsProvider store={createInMemorySettingsStore(settings)}>
        <WorkspaceProvider {...props}>
          <Workspace />
        </WorkspaceProvider>
      </SettingsProvider>
    </HotkeysProvider>,
  );

const searchInput = () => screen.queryByPlaceholderText(/type a command/i);

const viewport = () =>
  within(screen.getByRole("region", { name: /media viewport/i }));

describe("Workspace command palette integration", () => {
  // behavior: Mod+K opens the palette while focus is in the workspace (AC-001 / TC-001)
  it("should open the palette if Mod+K is pressed in the workspace", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    expect(searchInput()).not.toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");

    await waitFor(() => expect(searchInput()).toBeInTheDocument());
  });

  // behavior: Escape closes an open palette (AC-002 / TC-001)
  it("should close the palette if Escape is pressed while it is open", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    await user.keyboard("{Escape}");

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
  });

  // behavior: the palette opener itself is not listed as a runnable row (AC-003 / TC-002)
  it("should not list the 'open command palette' action as a row if the palette is open", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    expect(
      screen.queryByRole("option", { name: /open command palette/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /play \/ pause/i }),
    ).toBeInTheDocument();
  });

  // side-effect-contract: selecting "Play / pause" toggles the playback affordance and closes (AC-005 / TC-004)
  it("should toggle playback and close the palette if 'Play / pause' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("button", { name: /play/i });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    await user.click(screen.getByRole("option", { name: /play \/ pause/i }));

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: /pause/i })).toBeInTheDocument();
  });

  // side-effect-contract: spacebar toggles play/pause without opening the palette (bug 3)
  it("should toggle play to pause if the spacebar is pressed in the workspace", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("button", { name: /play/i });

    await user.keyboard("[Space]");

    expect(searchInput()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /pause/i }),
      ).toBeInTheDocument(),
    );
  });

  // side-effect-contract: the next-media global hotkey advances the active video without opening the palette (AC-006 / TC-005)
  it("should advance the active video in sorted order if the next-media hotkey is pressed without the palette open", async () => {
    const user = userEvent.setup();
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      initialSortKeys: ["title"],
    });

    // title-asc order is 1,3,9,12,21 -> next from "1 - Opening" is "3 - Intro"
    await user.keyboard("{Control>}{ArrowRight}{/Control}");

    expect(searchInput()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(viewport().getByText(/3 - Intro/i)).toBeInTheDocument(),
    );
  });

  // side-effect-contract: selecting "Toggle sidebar" hides the playlist and closes the palette (AC-005)
  it("should hide the sidebar and close the palette if 'Toggle sidebar' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("list", { name: /playlist/i });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());
    await user.click(screen.getByRole("option", { name: /toggle sidebar/i }));

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
    expect(
      screen.queryByRole("list", { name: /playlist/i }),
    ).not.toBeInTheDocument();
    // viewport survives a hidden sidebar (B5)
    expect(
      screen.getByRole("region", { name: /media viewport/i }),
    ).toBeInTheDocument();
  });

  // side-effect-contract: the toggle-sidebar global hotkey hides the playlist without opening the palette (AC-006)
  it("should hide the sidebar if the toggle-sidebar hotkey is pressed without the palette open", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("list", { name: /playlist/i });

    await user.keyboard("{Control>}b{/Control}");

    expect(searchInput()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("list", { name: /playlist/i }),
      ).not.toBeInTheDocument(),
    );
  });

  // side-effect-contract: selecting "Toggle transport bar" hides the transport and closes the palette (AC-005)
  it("should hide the transport bar and close the palette if 'Toggle transport bar' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("button", { name: /previous/i });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());
    await user.click(
      screen.getByRole("option", { name: /toggle transport bar/i }),
    );

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
    expect(
      screen.queryByRole("button", { name: /previous/i }),
    ).not.toBeInTheDocument();
    // viewport survives a hidden transport bar (B5)
    expect(
      screen.getByRole("region", { name: /media viewport/i }),
    ).toBeInTheDocument();
  });

  // side-effect-contract: the toggle-transport global hotkey hides the transport without opening the palette (AC-006)
  it("should hide the transport bar if the toggle-transport hotkey is pressed without the palette open", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await screen.findByRole("button", { name: /previous/i });

    await user.keyboard("{Control>}j{/Control}");

    expect(searchInput()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /previous/i }),
      ).not.toBeInTheDocument(),
    );
  });

  // side-effect-contract: running "Next media" with no active video is a safe no-op that still closes (AC-008 / TC-006)
  it("should not throw and should close if 'Next media' is run with no active video", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    await user.click(screen.getByRole("option", { name: /next media/i }));

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
  });

  // side-effect-contract: Delete drops the selected row from the playlist
  it("should remove the selected media from the sidebar if Delete is pressed", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-9" });

    const list = () => screen.getByRole("list", { name: /playlist/i });
    await screen.findByRole("list", { name: /playlist/i });
    expect(
      within(list()).getByRole("listitem", { name: /9 - Interlude/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Delete}");

    expect(
      within(list()).queryByRole("listitem", { name: /9 - Interlude/i }),
    ).not.toBeInTheDocument();
  });

  // behavior: EVERY registered action (except the palette opener) is runnable from the palette (no drift)
  it("should list a row for every registered action except the palette opener", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    for (const action of SHORTCUT_ACTIONS) {
      if (
        action.id === "open-command-palette" ||
        action.id === "close-settings"
      ) {
        continue;
      }
      expect(
        screen.getByRole("option", { name: new RegExp(action.name, "i") }),
      ).toBeInTheDocument();
    }
  });

  // side-effect-contract: the toggle-fullscreen action runs the fullscreen IPC (AC-015)
  it("should toggle fullscreen and close the palette if 'Toggle fullscreen' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    await user.click(
      screen.getByRole("option", { name: /toggle fullscreen/i }),
    );

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
    expect(toggleFullscreen).toHaveBeenCalled();
  });

  // side-effect-contract: F11 runs the fullscreen IPC by default
  it("should toggle fullscreen if F11 is pressed", async () => {
    const user = userEvent.setup();
    vi.mocked(toggleFullscreen).mockClear();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{F11}");

    await waitFor(() => expect(toggleFullscreen).toHaveBeenCalledTimes(1));
  });

  // behavior: a keyword ('bottom bar') matches the transport action even though its NAME differs (AC-015)
  it("should match the transport action by its 'bottom bar' keyword", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());

    await user.type(searchInput()!, "bottom bar");

    expect(
      screen.getByRole("option", { name: /toggle transport bar/i }),
    ).toBeInTheDocument();
  });

  // side-effect-contract: turning reveal-on-hover on hides the docked transport bar, because the
  // reveal only applies while the bar is hidden (requirement 1)
  it("should hide the transport bar if the reveal-on-hover hotkey turns it on", async () => {
    const user = userEvent.setup();
    renderWorkspace(
      { media: fixtureMedia, initialActiveMediaId: "v-1" },
      {
        ...DEFAULT_SETTINGS,
        revealTransportOnHover: false,
        transportHidden: false,
      },
    );

    await screen.findByRole("button", { name: /previous/i });

    await user.keyboard("{Control>}{Shift>}h{/Shift}{/Control}");

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /previous/i }),
      ).not.toBeInTheDocument(),
    );
  });

  // side-effect-contract: Mod+Shift+J toggles the Logs panel without opening the palette (AC-007)
  it("should show the Logs panel if the toggle-logs hotkey is pressed without the palette open", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    expect(screen.queryByRole("region", { name: "Logs" })).toBeNull();

    await user.keyboard("{Control>}{Shift>}j{/Shift}{/Control}");

    expect(searchInput()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Logs" })).toBeInTheDocument(),
    );
  });

  // side-effect-contract: selecting "Toggle logs panel" shows the Logs panel and closes the palette (AC-007)
  it("should show the Logs panel and close the palette if 'Toggle logs panel' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });

    await user.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(searchInput()).toBeInTheDocument());
    await user.click(
      screen.getByRole("option", { name: /toggle logs panel/i }),
    );

    await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
    expect(screen.getByRole("region", { name: "Logs" })).toBeInTheDocument();
  });
});

const runFromPalette = async (
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp,
) => {
  await user.keyboard("{Control>}k{/Control}");
  await waitFor(() => expect(searchInput()).toBeInTheDocument());
  await user.click(screen.getByRole("option", { name }));
  await waitFor(() => expect(searchInput()).not.toBeInTheDocument());
};

const sortSummary = () =>
  screen.getByRole("button", { name: "Sort by" }).textContent;

const SAVED_PROGRESS = {
  "/media/1 - Opening.mp4": {
    positionSec: 3725,
    durationSec: 7200,
    updatedAtMs: 1,
  },
};

const resumeGroup = () =>
  screen.queryByRole("group", { name: /resume playback/i });

describe("Workspace actions without a palette entry before", () => {
  // side-effect-contract: the sort dropdown's "Type" checkbox action runs from the palette
  it("should add type to the sort fields if 'Toggle sort by type' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      initialSortKeys: ["title"],
    });
    await screen.findByRole("list", { name: /playlist/i });

    await runFromPalette(user, /toggle sort by type/i);

    expect(sortSummary()).toBe("Sort: Title, Type");
  });

  // side-effect-contract: the toggle-sort-title hotkey drops title from the sort fields
  it("should remove title from the sort fields if the toggle-sort-title hotkey is pressed", async () => {
    const user = userEvent.setup();
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      initialSortKeys: ["title"],
    });
    await screen.findByRole("list", { name: /playlist/i });

    await user.keyboard("{Control>}{Shift>}n{/Shift}{/Control}");

    await waitFor(() => expect(sortSummary()).toBe("Sort by"));
  });

  // side-effect-contract: "Clear logs" empties the Logs panel like its Clear button
  it("should empty the Logs panel if 'Clear logs' is selected", async () => {
    const user = userEvent.setup();
    const stream: LogStream = {
      subscribe: (onLine) => {
        onLine("[2026-08-15T09:00:00Z][INFO] playback: open path=/x.mkv", 3);
        return Promise.resolve(() => {});
      },
    };
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      logStream: stream,
    });
    await screen.findByRole("list", { name: /playlist/i });
    await user.keyboard("{Control>}{Shift>}j{/Shift}{/Control}");
    const logs = await screen.findByRole("region", { name: "Logs" });
    await waitFor(() =>
      expect(within(logs).getAllByRole("listitem").length).toBeGreaterThan(0),
    );

    await runFromPalette(user, /clear logs/i);

    expect(within(logs).queryAllByRole("listitem")).toHaveLength(0);
  });

  // side-effect-contract: the resume-playback hotkey answers the prompt with the saved position
  it("should continue from the saved position if the resume-playback hotkey is pressed", async () => {
    const user = userEvent.setup();
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      initialProgress: SAVED_PROGRESS,
    });
    await waitFor(() => expect(resumeGroup()).toBeInTheDocument());

    await user.keyboard("{Control>}{Enter}{/Control}");

    await waitFor(() => expect(resumeGroup()).not.toBeInTheDocument());
    expect(screen.getByText(/^01:02:05 \//)).toBeInTheDocument();
  });

  // side-effect-contract: "Play from start" answers the prompt without jumping
  it("should hide the resume prompt and stay at the start if 'Play from start' is selected", async () => {
    const user = userEvent.setup();
    renderWorkspace({
      media: fixtureMedia,
      initialActiveMediaId: "v-1",
      initialProgress: SAVED_PROGRESS,
    });
    await waitFor(() => expect(resumeGroup()).toBeInTheDocument());

    await runFromPalette(user, /play from start/i);

    expect(resumeGroup()).not.toBeInTheDocument();
    expect(screen.queryByText(/^01:02:05 \//)).not.toBeInTheDocument();
  });

  // side-effect-contract: resuming with no prompt shown is a safe no-op that still closes
  it("should not throw and should close if 'Resume from saved position' is run with no prompt", async () => {
    const user = userEvent.setup();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });
    await screen.findByRole("list", { name: /playlist/i });

    await runFromPalette(user, /resume from saved position/i);

    expect(resumeGroup()).not.toBeInTheDocument();
  });

  // side-effect-contract: "Quit app" runs the same quit IPC as the viewport context menu
  it("should quit the app if 'Quit app' is selected", async () => {
    const user = userEvent.setup();
    vi.mocked(quitApp).mockClear();
    renderWorkspace({ media: fixtureMedia, initialActiveMediaId: "v-1" });
    await screen.findByRole("list", { name: /playlist/i });

    await runFromPalette(user, /quit app/i);

    expect(quitApp).toHaveBeenCalledTimes(1);
  });
});
