import {
  Button,
  ShortcutsSection,
  UpdatesSection,
  useActionHotkeys,
  useUpdater,
} from "@pziel/pureui";
import { createRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { PlaybackSection } from "@/components/settings/playback-section";
import { ThemeSection } from "@/components/settings/theme-section";
import { log } from "@/lib/logging/log";
import { useSettings } from "@/lib/settings/settings-context";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { findConflict, resolveShortcuts } from "@/lib/shortcuts/resolve";
import { useEffectiveShortcuts } from "@/lib/shortcuts/use-effective-shortcuts";
import { updateToastSink } from "@/lib/updater/update-toast-sink";
import { rootRoute } from "@/routes/__root";

function ShortcutSettings() {
  const {
    settings,
    addShortcut,
    removeShortcut,
    replaceShortcut,
    resetShortcut,
  } = useSettings();

  return (
    <ShortcutsSection
      actions={SHORTCUT_ACTIONS}
      effective={resolveShortcuts(settings.shortcuts)}
      overrides={settings.shortcuts}
      store={{
        add: addShortcut,
        remove: removeShortcut,
        replace: replaceShortcut,
        reset: resetShortcut,
      }}
      findConflict={findConflict}
      help={
        <>
          Press Add and type a combination to bind it; an action can have
          several. Remove the × on a binding to drop it (removing the last one
          disables the action). Escape cancels recording, so it cannot be
          assigned.
        </>
      }
    />
  );
}

function SettingsPage() {
  const navigate = useNavigate();
  const { controller, getVersion } = useUpdater();

  useEffect(() => {
    log.info("navigation: settings page entered");
    return () => log.info("navigation: settings page left");
  }, []);

  useActionHotkeys(
    {
      "close-settings": () => {
        log.info("navigation: close settings");
        void navigate({ to: "/" });
      },
    },
    useEffectiveShortcuts(),
    { ignoreInputs: true, preventDefault: true },
  );

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b px-4 py-2">
        <h1 className="text-lg font-semibold">Settings</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/">Back</Link>
        </Button>
      </header>
      <div className="flex flex-1 flex-col gap-6 overflow-auto p-4">
        <PlaybackSection />
        <ThemeSection />
        <ShortcutSettings />
        <UpdatesSection
          controller={controller}
          getVersion={getVersion}
          sink={updateToastSink}
          notify={{ info: toast, error: toast.error }}
        />
      </div>
    </div>
  );
}

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});
