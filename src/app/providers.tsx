import {
  createAppVersionGetter,
  createHandleUpdateToastSink,
  installBrowserDefaultGuards,
  UpdateChecker,
  UpdaterProvider,
} from "@pziel/pureui";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { type ReactNode, useEffect, useState } from "react";
import { ToastProvider, useToast } from "@/components/ui/toast";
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

// Bridges the injected controller into the ToastProvider's `show`, so the
// startup checker drives pureplayer's own toast presentation (the sink is the
// app-owned half of the DI seam; pureui owns the flow).
function UpdateCheckerBridge({
  controller,
}: {
  controller: ReturnType<typeof createUpdateControllerForEnv>;
}) {
  const { show } = useToast();
  const [sink] = useState(() => createHandleUpdateToastSink(show));
  return <UpdateChecker controller={controller} sink={sink} />;
}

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
              <ToastProvider>
                <UpdaterProvider
                  controller={updateController}
                  getVersion={getAppVersion}
                >
                  <UpdateCheckerBridge controller={updateController} />
                  {children}
                </UpdaterProvider>
              </ToastProvider>
            </HotkeysProvider>
          </ThemeProvider>
        </ProgressProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
