import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createInMemorySettingsStore } from "@/lib/settings/in-memory-store";
import {
  DEFAULT_SETTINGS,
  type Settings,
  type ThemeColors,
  type ThemeMode,
} from "@/lib/settings/settings";
import { SettingsProvider } from "@/lib/settings/settings-context";
import { ThemeProvider, useTheme } from "@/lib/theme/theme-context";

// Stage 2 - Themes feature. useTheme() is EXTENDED to also return:
//  - colors: ThemeColors          (the sparse overrides from settings)
//  - effectiveColors: ThemeColors (= applyDefaults(colors, DEFAULT_THEME_COLORS))
//  - setColors(colors)            (persists via saveThemeColors)
// As a side effect it applies the active effective mode's app-token vars to
// document.documentElement via applyThemeVars (set on override, cleared otherwise),
// re-applied on a mode flip. PP model is FLATTENED: colors.light is a flat map.

// jsdom has no matchMedia - controllable stub (copied from the Stage 1 test).
type MediaListener = (event: { matches: boolean }) => void;

function stubMatchMedia(initialMatches: boolean) {
  const listeners = new Set<MediaListener>();
  const mql = {
    matches: initialMatches,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (_type: string, listener: MediaListener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: MediaListener) => {
      listeners.delete(listener);
    },
    addListener: (listener: MediaListener) => listeners.add(listener),
    removeListener: (listener: MediaListener) => listeners.delete(listener),
    dispatchEvent: () => true,
  };
  window.matchMedia = ((query: string) => {
    void query;
    return mql;
  }) as unknown as typeof window.matchMedia;
}

const LIGHT_PRIMARY = "oklch(0.55 0.22 27)";

const lightPrimaryOverride: ThemeColors = {
  light: { primary: LIGHT_PRIMARY },
  dark: {},
};

function ColorProbe() {
  const { colors, effectiveColors, setColors } = useTheme();
  return (
    <div>
      <span data-testid="override-primary">{colors.light.primary ?? ""}</span>
      <span data-testid="effective-primary">
        {effectiveColors.light.primary ?? ""}
      </span>
      <span data-testid="effective-bg">
        {effectiveColors.light.background ?? ""}
      </span>
      <button
        type="button"
        onClick={() =>
          setColors({ light: { background: "oklch(0.99 0 0)" }, dark: {} })
        }
      >
        set colors
      </button>
    </div>
  );
}

function renderWithColors(mode: ThemeMode, colors: ThemeColors) {
  stubMatchMedia(false);
  const seeded: Settings = { ...DEFAULT_SETTINGS, theme: { mode, colors } };
  const store = createInMemorySettingsStore(seeded);

  return render(
    <SettingsProvider store={store}>
      <ThemeProvider>
        <ColorProbe />
      </ThemeProvider>
    </SettingsProvider>,
  );
}

afterEach(() => {
  document.documentElement.classList.remove("dark");
  document.documentElement.removeAttribute("style");
  // @ts-expect-error - clean the stub between tests.
  delete window.matchMedia;
});

describe("ThemeProvider colors", () => {
  // AC-007 - behavior: an un-overridden effective token stays at its built-in default.
  it("should expose effectiveColors as the override layered over the built-in defaults", async () => {
    renderWithColors("light", lightPrimaryOverride);

    expect(await screen.findByTestId("effective-bg")).toHaveTextContent(
      "oklch(1 0 0)",
    );
    expect(screen.getByTestId("effective-primary")).toHaveTextContent(
      LIGHT_PRIMARY,
    );
  });

  // AC-005 - side-effect-contract: a light primary override sets --primary on the
  // <html> element when the effective mode is light.
  it("should set --primary on document.documentElement if light primary is overridden and mode is light", async () => {
    renderWithColors("light", lightPrimaryOverride);

    await waitFor(() => {
      expect(
        document.documentElement.style.getPropertyValue("--primary").trim(),
      ).toBe(LIGHT_PRIMARY);
    });
  });

  // AC-007 / spec §6 - side-effect-contract: a light-only override leaves the var
  // CLEARED while the effective mode is dark (dark has no override).
  it("should NOT set --primary if the effective mode is dark and only light is overridden", async () => {
    renderWithColors("dark", lightPrimaryOverride);

    await waitFor(() => {
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    });
    expect(
      document.documentElement.style.getPropertyValue("--primary").trim(),
    ).toBe("");
  });

  // AC-005 - side-effect-contract: persisting an override then re-rendering applies
  // the new inline var (the colors flow back from settings to the DOM).
  it("should apply a setColors override to the DOM through useTheme", async () => {
    const user = userEvent.setup();
    renderWithColors("light", { light: {}, dark: {} });

    await screen.findByTestId("override-primary");
    await act(async () => {
      await user.click(screen.getByRole("button", { name: /set colors/i }));
    });

    await waitFor(() => {
      expect(
        document.documentElement.style.getPropertyValue("--background").trim(),
      ).toBe("oklch(0.99 0 0)");
    });
  });
});
