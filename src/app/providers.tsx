import {
  createAppVersionGetter,
  createSonnerUpdateToastSink,
  installBrowserDefaultGuards,
  Toaster,
  UpdateChecker,
  UpdaterProvider,
} from "@pziel/pureui";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { log } from "@/lib/logging/log";
import { demoSettings } from "@/lib/playlist/demo-seed";
import { ProgressProvider } from "@/lib/progress/progress-context";
import {
  createInMemoryProgressStore,
  createTauriProgressStore,
} from "@/lib/progress/progress-store";
import { isDevBrowser } from "@/lib/runtime/environment";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { createTauriSettingsStore } from "@/lib/settings/tauri-store";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { createUpdateControllerForEnv } from "@/lib/updater/update-controller-for-env";

const getAppVersion = createAppVersionGetter({ isTauri, getVersion });

const updateToastSink = createSonnerUpdateToastSink(toast);

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
  );
  // The dev-browser build seeds the in-memory store with the demo settings;
  // the Tauri build and jsdom keep the Tauri-backed adapter.
  const [settingsStore] = useState(() => {
    log.info(`app: settings store=${isDevBrowser() ? "in-memory" : "tauri"}`);
    return isDevBrowser()
      ? createInMemorySettingsStore(demoSettings())
      : createTauriSettingsStore();
  });
  // Same split as settings: the dev browser has no Tauri store plugin.
  const [progressStore] = useState(() => {
    log.info(`app: progress store=${isDevBrowser() ? "in-memory" : "tauri"}`);
    return isDevBrowser()
      ? createInMemoryProgressStore()
      : createTauriProgressStore();
  });
  const [updateController] = useState(createUpdateControllerForEnv);

  useEffect(() => {
    log.debug("app: installing browser default guards");
    installBrowserDefaultGuards(window);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider store={settingsStore}>
        <ProgressProvider store={progressStore}>
          <ThemeProvider>
            <HotkeysProvider>
              <UpdaterProvider
                controller={updateController}
                getVersion={getAppVersion}
              >
                <UpdateChecker
                  controller={updateController}
                  sink={updateToastSink}
                />
                {children}
              </UpdaterProvider>
              <Toaster />
            </HotkeysProvider>
          </ThemeProvider>
        </ProgressProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
