import {
  CommandPalette,
  PANEL_RESIZE_STEP,
  type PaletteCommand,
  type PanelResizeTarget,
  stepLayout,
  useActionHotkeys,
} from "@pziel/pureui";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { DropOverlay } from "@/components/workspace/drop-overlay";
import { mediaFromPaths } from "@/components/workspace/media-from-paths";
import { useWorkspace } from "@/components/workspace/workspace-context";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import { log, logError } from "@/lib/logging/log";
import { useSettings } from "@/lib/settings/settings-context";
import {
  SHORTCUT_ACTIONS,
  type ShortcutActionId,
} from "@/lib/shortcuts/registry";
import { useEffectiveShortcuts } from "@/lib/shortcuts/use-effective-shortcuts";
import {
  expandDroppedPaths,
  openMediaFiles,
  quitApp,
  setMiniWindow,
  takePendingOpenPaths,
  toggleFullscreen,
  watchFileDrop,
  watchFullscreen,
  watchOpenPaths,
  watchWindowFocus,
} from "@/lib/tauri";
import { useThemeToggle } from "@/lib/theme/theme-context";
import {
  type PanelGroupKey,
  resolveResizeTarget,
} from "@/lib/workspace/panel-resize";

type WorkspaceProps = {
  // The player stays mounted while another route (Settings) covers it, so its
  // window-level hotkeys have to stop firing behind that page.
  hotkeysEnabled?: boolean;
};

export function Workspace({ hotkeysEnabled = true }: WorkspaceProps = {}) {
  const {
    loadMedia,
    addMedia,
    openMedia,
    removeMedia,
    selectedNodeId,
    togglePlay,
    nextMedia,
    prevMedia,
    seekBy,
    stepFrame,
    changeVolume,
    toggleMute,
    changeRate,
    cycleRepeat,
    toggleShuffle,
    toggleSortDirection,
    toggleSidebar,
    isSidebarVisible,
    toggleContent,
    isContentVisible,
    toggleTransport,
    isTransportVisible,
    toggleLogs,
    clearLogLines,
    acceptResume,
    dismissResume,
    toggleSortKey,
    setFullscreen,
    rotateClockwise,
    cycleFitMode,
    zoomBy,
    toggleInvertColors,
    resetViewportTransform,
    setSubtitlePickerOpen,
    setAudioPickerOpen,
    getPanelGroup,
  } = useWorkspace();
  const { settings, saveRevealTransportOnHover } = useSettings();
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pointerTarget, setPointerTarget] =
    useState<PanelResizeTarget<PanelGroupKey> | null>(null);
  const [paletteResizeTarget, setPaletteResizeTarget] =
    useState<PanelResizeTarget<PanelGroupKey> | null>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) =>
      setPointerTarget(resolveResizeTarget(event.target as Element | null));
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const resizeFocusedPanel = (deltaPct: number) => {
    const target =
      resolveResizeTarget(document.activeElement) ??
      (isPaletteOpen ? paletteResizeTarget : pointerTarget);
    if (target === null || !isContentVisible) {
      return;
    }
    const handle = getPanelGroup(target.group);
    if (handle === null) {
      return;
    }
    const layout = handle.getLayout();
    if (typeof layout[target.panelId] !== "number") {
      return;
    }
    log.info(`layout: panel resize group=${target.group} delta=${deltaPct}`);
    handle.setLayout(stepLayout(layout, target, deltaPct));
  };
  const navigate = useNavigate();

  // Drive isFullscreen from the REAL window state (every path: native F11, green
  // button, double-click) and re-arm the WKWebView first responder on each
  // transition + focus gain so keyboard input survives fullscreen (tao#208).
  useEffect(() => {
    const fsPromise = watchFullscreen(setFullscreen);
    const focusPromise = watchWindowFocus();
    log.info("window: fullscreen + focus watchers attached");
    return () => {
      void fsPromise.then((unlisten) => unlisten());
      void focusPromise.then((unlisten) => unlisten());
    };
  }, [setFullscreen]);

  // Drop files/folders onto the window -> expand (recurse folders + filter) in
  // Rust, then APPEND. The overlay tracks the live drag state.
  useEffect(() => {
    const dropPromise = watchFileDrop(async (event) => {
      if (event.type === "enter") {
        setIsDragging(true);
        return;
      }
      if (event.type === "leave") {
        setIsDragging(false);
        return;
      }
      setIsDragging(false);
      try {
        const paths = await expandDroppedPaths(event.paths);
        log.info(
          `drag: drop paths=${event.paths.length} media=${paths.length}`,
        );
        addMedia(mediaFromPaths(paths));
      } catch (error) {
        logError("drag: expand failed", error);
      }
    });
    return () => {
      void dropPromise.then((unlisten) => unlisten());
    };
  }, [addMedia]);

  // Files handed to us by the OS (file association double-click, or a second
  // launch forwarded by the single-instance plugin): drain the queue on mount
  // for the cold start, then drain again on every `app://open-paths` poke.
  // Opening a file APPENDS it to the playlist and plays it (unlike the Open
  // dialog, which replaces).
  useEffect(() => {
    const drain = async () => {
      const paths = await takePendingOpenPaths();
      log.info(`open-files: pending paths=${paths.length}`);
      if (paths.length > 0) {
        openMedia(mediaFromPaths(paths));
      }
    };
    void drain();
    const openPromise = watchOpenPaths(() => {
      void drain();
    });
    return () => {
      void openPromise.then((unlisten) => unlisten());
    };
  }, [openMedia]);

  const openFiles = async () => {
    log.info("open-files: dialog opened");
    const paths = await openMediaFiles();
    log.info(`open-files: dialog selected paths=${paths.length}`);
    if (paths.length === 0) {
      return;
    }
    loadMedia(mediaFromPaths(paths));
  };

  const toggleTheme = useThemeToggle();
  const handlers: Partial<Record<ShortcutActionId, () => void>> = {
    "open-files": () => void openFiles(),
    "quit-app": () => void quitApp(),
    "toggle-play": togglePlay,
    "resume-playback": acceptResume,
    "resume-from-start": dismissResume,
    "next-media": nextMedia,
    "prev-media": prevMedia,
    "remove-selected-media": () => {
      if (!selectedNodeId) {
        log.info("playlist: remove skipped, no selection");
        return;
      }
      removeMedia(selectedNodeId);
    },
    "seek-forward": () => seekBy(5),
    "seek-back": () => seekBy(-5),
    "seek-forward-fine": () => seekBy(1),
    "seek-back-fine": () => seekBy(-1),
    "frame-step-forward": () => stepFrame(1),
    "frame-step-back": () => stepFrame(-1),
    "volume-up": () => changeVolume(0.05),
    "volume-down": () => changeVolume(-0.05),
    "toggle-mute": toggleMute,
    "speed-up": () => changeRate(0.1),
    "speed-down": () => changeRate(-0.1),
    "toggle-shuffle": toggleShuffle,
    "cycle-repeat": cycleRepeat,
    "toggle-sort-direction": toggleSortDirection,
    "toggle-sort-title": () => toggleSortKey("title"),
    "toggle-sort-type": () => toggleSortKey("type"),
    "toggle-sidebar": () => {
      toggleSidebar();
      // In mini (content hidden) the sidebar reflows into a top bar, so flipping
      // it changes the mini window height - resize to match the new layout.
      if (!isContentVisible) {
        void setMiniWindow({
          contentVisible: false,
          sidebarVisible: !isSidebarVisible,
        });
      }
    },
    "toggle-transport": toggleTransport,
    "toggle-logs": toggleLogs,
    "clear-logs": clearLogLines,
    "panel-expand": () => resizeFocusedPanel(PANEL_RESIZE_STEP),
    "panel-shrink": () => resizeFocusedPanel(-PANEL_RESIZE_STEP),
    "toggle-mini-player": () => {
      log.info(`layout: mini-player active=${isContentVisible}`);
      toggleContent();
      void setMiniWindow({
        contentVisible: !isContentVisible,
        sidebarVisible: isSidebarVisible,
      });
    },
    "toggle-fullscreen": () => {
      log.info("window: fullscreen toggle requested");
      void toggleFullscreen();
    },
    "toggle-theme": toggleTheme,
    "toggle-reveal-transport": () => {
      const reveal = !settings.revealTransportOnHover;
      log.info(`settings: reveal transport on hover=${reveal}`);
      saveRevealTransportOnHover(reveal);
      // Reveal-on-hover only applies while the bar is hidden: turning it on
      // hides the docked transport bar now (toggleTransport also persists it).
      if (reveal && isTransportVisible) {
        log.info("layout: transport hidden=true (reveal transport on hover)");
        toggleTransport();
      }
    },
    "open-settings": () => {
      log.info("navigation: open settings");
      void navigate({ to: "/settings" });
    },
    "rotate-cw": rotateClockwise,
    "cycle-fit-mode": cycleFitMode,
    "zoom-in": () => zoomBy(0.1),
    "zoom-out": () => zoomBy(-0.1),
    "toggle-invert-colors": toggleInvertColors,
    "reset-viewport": resetViewportTransform,
    "change-subtitles": () => {
      log.info("track: subtitle picker opened");
      setSubtitlePickerOpen(true);
    },
    "change-audio": () => {
      log.info("track: audio picker opened");
      setAudioPickerOpen(true);
    },
  };

  useActionHotkeys(
    {
      ...handlers,
      "open-command-palette": () => {
        log.info("ui: command palette opened");
        setPaletteResizeTarget(
          resolveResizeTarget(document.activeElement) ?? pointerTarget,
        );
        setIsPaletteOpen(true);
      },
    },
    useEffectiveShortcuts(),
    { ignoreInputs: true, preventDefault: true, enabled: hotkeysEnabled },
  );

  const commands: PaletteCommand[] = SHORTCUT_ACTIONS.filter(
    (action) => action.id !== "open-command-palette",
  )
    .map((action): PaletteCommand | null => {
      const run = handlers[action.id];
      if (!run) {
        return null;
      }
      return {
        key: action.id,
        name: action.name,
        binding: action.defaultHotkey,
        keywords: action.keywords ?? [],
        run,
      };
    })
    .filter((command): command is PaletteCommand => command !== null);

  return (
    <div className="relative h-full w-full">
      <WorkspaceLayout />
      {isDragging && <DropOverlay />}
      <CommandPalette
        open={isPaletteOpen}
        onOpenChange={setIsPaletteOpen}
        commands={commands}
        loop
        disablePointerSelection
      />
    </div>
  );
}
