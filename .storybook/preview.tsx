import type { Decorator, Preview } from "@storybook/react-vite";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { type ReactNode, useState } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type ThemeMode,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider } from "@/lib/theme/theme-context";
import { handleStoryIpc, STORY_WINDOW_LABEL } from "@/test/stories";
import "@/index.css";

// The viewport always starts the native mpv player, and every log line goes to
// tauri-plugin-log once an IPC bridge exists: a fake bridge answers both, so
// stories render in a plain browser without error-path console noise.
mockWindows(STORY_WINDOW_LABEL);
mockIPC(handleStoryIpc, { shouldMockEvents: true });

function StoryProviders({
  settings,
  children,
}: {
  settings: Settings;
  children: ReactNode;
}) {
  const [store] = useState(() => createInMemorySettingsStore(settings));
  return (
    <SettingsProvider store={store}>
      <ThemeProvider>
        <HotkeysProvider>
          <ToastProvider>{children}</ToastProvider>
        </HotkeysProvider>
      </ThemeProvider>
    </SettingsProvider>
  );
}

const withAppProviders: Decorator = (Story, context) => {
  const overrides = (context.parameters.settings ?? {}) as Partial<Settings>;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...overrides,
    theme: {
      ...DEFAULT_SETTINGS.theme,
      ...overrides.theme,
      mode: overrides.theme?.mode ?? (context.globals.theme as ThemeMode),
    },
  };
  return (
    <StoryProviders key={JSON.stringify(settings)} settings={settings}>
      <Story />
    </StoryProviders>
  );
};

const preview: Preview = {
  decorators: [withAppProviders],
  globalTypes: {
    theme: {
      description: "App theme mode",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: ["light", "dark"],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;
