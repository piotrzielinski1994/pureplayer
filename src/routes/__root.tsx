import {
  createNoopWindowController,
  type WindowController,
  WindowFullscreenSync,
} from "@pziel/pureui";
import {
  createRootRoute,
  Link,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { isTauri } from "@tauri-apps/api/core";
import { useMemo, useState } from "react";
import { PlayerPage } from "@/app/player-page";
import { log } from "@/lib/logging/log";
import { useSettings } from "@/lib/settings/settings-context";
import { createWindowController } from "@/lib/window/window-controller";

function createWindowControllerForEnv(): WindowController {
  return isTauri() ? createWindowController() : createNoopWindowController();
}

export function WindowFullscreenSettingsSync({
  controller,
}: {
  controller: WindowController;
}) {
  const { settings, saveWindowFullscreen } = useSettings();
  const restoreLogged = useMemo<WindowController>(
    () => ({
      ...controller,
      setFullscreen: (fullscreen) => {
        log.info("window: restore fullscreen");
        return controller.setFullscreen(fullscreen);
      },
    }),
    [controller],
  );
  return (
    <WindowFullscreenSync
      controller={restoreLogged}
      saved={settings.windowFullscreen}
      onSave={saveWindowFullscreen}
    />
  );
}

// The player is the app itself, so it is mounted here - not by the "/" route -
// and every other route is painted ON TOP of it. Navigating (e.g. to Settings)
// therefore never unmounts the playing surface: mpv keeps rendering into its
// native window, and a remount could not re-attach that window (the picture
// would stay gone while the audio played on). Same rule as the mini player:
// hide the player, never unmount it.
function RootLayout() {
  const isPlayerRoute = useRouterState({
    select: (state) => state.location.pathname === "/",
  });
  const [windowController] = useState(createWindowControllerForEnv);

  return (
    <div className="relative h-full w-full">
      <WindowFullscreenSettingsSync controller={windowController} />
      <PlayerPage isActive={isPlayerRoute} />
      {!isPlayerRoute && (
        // Above the player's own overlays (transport z-20, corner text z-10);
        // the pages it hosts paint an opaque background themselves.
        <div className="absolute inset-0 z-50">
          <Outlet />
        </div>
      )}
    </div>
  );
}

function NotFound() {
  return (
    <div className="h-full w-full bg-background p-6">
      <h1 className="text-xl font-semibold">404 - Not found</h1>
      <p className="text-muted-foreground">
        The page you are looking for does not exist.
      </p>
      <Link to="/" className="underline">
        Go home
      </Link>
    </div>
  );
}

export const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});
