import {
  APP_TOKENS,
  applyThemeVars,
  ThemeProvider as BaseThemeProvider,
  type ThemeContextValue,
  useTheme as useBaseTheme,
  useThemeOptional as useBaseThemeOptional,
  useThemeToggle as useBaseThemeToggle,
} from "@pziel/pureui";
import type { ReactNode } from "react";
import { toast } from "sonner";
import type { ThemeColors } from "@/lib/settings/settings";
import { useSettings } from "@/lib/settings/settings-context";
import { applyDefaults } from "@/lib/theme/overrides";
import { DEFAULT_THEME_COLORS } from "@/lib/theme/theme-defaults";
import { useWindowIcon } from "@/lib/theme/window-icon";

const computeEffectiveColors = (colors: ThemeColors): ThemeColors =>
  applyDefaults(colors, DEFAULT_THEME_COLORS);

// Thin wrapper over pureui's generic ThemeProvider: wires this app's settings +
// color subsystem (savers, inline-var writer, defaults merge) into the shared
// provider that owns mode resolution and the `.dark` toggle.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings, saveThemeMode, saveThemeColors } = useSettings();
  return (
    <BaseThemeProvider<ThemeColors>
      mode={settings.theme.mode}
      colors={settings.theme.colors}
      setMode={saveThemeMode}
      setColors={saveThemeColors}
      computeEffectiveColors={computeEffectiveColors}
      applyVars={(el, m, c) => applyThemeVars(el, m, { tokens: c }, APP_TOKENS)}
    >
      <WindowIconSync />
      {children}
    </BaseThemeProvider>
  );
}

function WindowIconSync() {
  useWindowIcon(useBaseTheme().effectiveMode);
  return null;
}

export function useTheme(): ThemeContextValue<ThemeColors> {
  return useBaseTheme<ThemeColors>();
}

export function useThemeOptional(): ThemeContextValue<ThemeColors> | null {
  return useBaseThemeOptional<ThemeColors>();
}

export function useThemeToggle(): () => void {
  return useBaseThemeToggle(toast);
}
