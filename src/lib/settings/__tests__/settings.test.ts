import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type Settings,
} from "@/lib/settings/settings";

describe("mergeSettings", () => {
  // behavior: a valid full settings object passes through unchanged (AC-002, TC-007)
  it("should pass a valid full settings object through unchanged", () => {
    const full: Settings = {
      version: 1,
      shortcuts: { "toggle-play": ["Mod+P"] },
      layout: { sidebar: 25, content: 75 },
      volume: 0.5,
      isMuted: true,
      playbackRate: 1.5,
      sidebarHidden: true,
      transportHidden: true,
      revealTransportOnHover: false,
      sortDirection: "desc",
      windowFullscreen: true,
      theme: { mode: "dark", colors: { light: {}, dark: {} } },
    };

    expect(mergeSettings(DEFAULT_SETTINGS, full)).toEqual(full);
  });

  // behavior: a non-object partial yields DEFAULT_SETTINGS (AC-002, TC-007, E-2)
  it("should return defaults if the partial is null", () => {
    expect(mergeSettings(DEFAULT_SETTINGS, null)).toEqual(DEFAULT_SETTINGS);
  });

  // behavior: an unknown version yields DEFAULT_SETTINGS (AC-002, TC-007)
  it("should return defaults if the version is unknown", () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { version: 99 })).toEqual(
      DEFAULT_SETTINGS,
    );
  });
});

describe("mergeSettings theme", () => {
  // behavior: theme defaults to system mode if the key is absent (AC-004)
  it("should default theme.mode to system if theme is absent", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { volume: 0.5 });

    expect(merged.theme.mode).toBe("system");
  });

  // behavior: a valid mode is kept (AC-004)
  it("should keep a valid 'dark' theme mode", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { theme: { mode: "dark" } });

    expect(merged.theme.mode).toBe("dark");
  });

  // behavior: a bad mode string falls back to the default system mode (AC-004, E-2)
  it("should fall back to system if theme.mode is not a known mode", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      theme: { mode: "solarized" },
    });

    expect(merged.theme.mode).toBe("system");
  });
});

describe("mergeSettings theme colors", () => {
  // behavior: colors default to empty per-mode maps if absent (AC-006, AC-007)
  it("should default theme.colors to empty maps if the key is absent", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { theme: { mode: "dark" } });

    expect(merged.theme.colors).toEqual({ light: {}, dark: {} });
  });

  // behavior: a known app token with a string value is kept per mode (AC-005, AC-006)
  it("should keep a known app-token override with a string value", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      theme: {
        mode: "light",
        colors: {
          light: { primary: "oklch(0.55 0.22 27)" },
          dark: { background: "oklch(0.12 0 0)" },
        },
      },
    });

    expect(merged.theme.colors.light.primary).toBe("oklch(0.55 0.22 27)");
    expect(merged.theme.colors.dark.background).toBe("oklch(0.12 0 0)");
  });

  // behavior: an unknown token key is dropped by the merge (AC-010)
  it("should drop an unknown token key", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      theme: {
        mode: "light",
        colors: {
          light: { primary: "oklch(0.55 0.22 27)", bogus: "oklch(0.5 0 0)" },
          dark: {},
        },
      },
    });

    expect(merged.theme.colors.light).not.toHaveProperty("bogus");
    expect(merged.theme.colors.light.primary).toBe("oklch(0.55 0.22 27)");
  });

  // behavior: a non-string token value is dropped by the merge (AC-010)
  it("should drop a non-string token value", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      theme: {
        mode: "light",
        colors: {
          light: { primary: 42, background: "oklch(0.99 0 0)" },
          dark: {},
        },
      },
    });

    expect(merged.theme.colors.light).not.toHaveProperty("primary");
    expect(merged.theme.colors.light.background).toBe("oklch(0.99 0 0)");
  });

  // behavior: a non-object per-mode value yields an empty map for that mode (AC-010, E-2)
  it("should yield an empty map if a per-mode colors value is not an object", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      theme: {
        mode: "light",
        colors: { light: 42, dark: { primary: "oklch(0.9 0 0)" } },
      },
    });

    expect(merged.theme.colors.light).toEqual({});
    expect(merged.theme.colors.dark.primary).toBe("oklch(0.9 0 0)");
  });
});

describe("mergeSettings per-field type guards", () => {
  // behavior: a non-number volume falls back to the default (AC-002, TC-007, E-2)
  it("should fall back to default volume if volume is not a number", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { volume: "loud" });

    expect(merged.volume).toBe(DEFAULT_SETTINGS.volume);
  });

  // behavior: a non-boolean isMuted falls back to the default (AC-002, TC-007, E-2)
  it("should fall back to default isMuted if isMuted is not a boolean", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { isMuted: "yes" });

    expect(merged.isMuted).toBe(DEFAULT_SETTINGS.isMuted);
  });

  // behavior: a non-number playbackRate falls back to the default (AC-002, E-2)
  it("should fall back to default playbackRate if it is not a number", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { playbackRate: null });

    expect(merged.playbackRate).toBe(DEFAULT_SETTINGS.playbackRate);
  });

  // behavior: a non-boolean sidebarHidden falls back to the default (AC-002, E-2)
  it("should fall back to default sidebarHidden if it is not a boolean", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { sidebarHidden: 1 });

    expect(merged.sidebarHidden).toBe(DEFAULT_SETTINGS.sidebarHidden);
  });

  // behavior: a non-boolean transportHidden falls back to the default (AC-002, E-2)
  it("should fall back to default transportHidden if it is not a boolean", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { transportHidden: "no" });

    expect(merged.transportHidden).toBe(DEFAULT_SETTINGS.transportHidden);
  });

  // behavior: a non-boolean revealTransportOnHover falls back to the default (AC-014, E-2)
  it("should fall back to default revealTransportOnHover if it is not a boolean", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      revealTransportOnHover: "yes",
    });

    expect(merged.revealTransportOnHover).toBe(
      DEFAULT_SETTINGS.revealTransportOnHover,
    );
  });

  // behavior: a bad sortDirection falls back to the default (AC-002, TC-007, E-2)
  it("should fall back to default sortDirection if it is not asc or desc", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      sortDirection: "sideways",
    });

    expect(merged.sortDirection).toBe(DEFAULT_SETTINGS.sortDirection);
  });
});

describe("mergeSettings layout", () => {
  // behavior: layout defaults to an empty map if absent (AC-013, E-1)
  it("should default layout to an empty map if the key is absent", () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { volume: 0.5 }).layout).toEqual({});
  });

  // behavior: a layout with a non-number value falls back to empty (AC-013, E-2)
  it("should fall back to an empty layout if a value is not a number", () => {
    expect(
      mergeSettings(DEFAULT_SETTINGS, { layout: { sidebar: "wide" } }).layout,
    ).toEqual({});
  });
});

describe("mergeSettings shortcuts", () => {
  // behavior: shortcuts defaults to an empty map if absent (AC-002, E-1)
  it("should default shortcuts to an empty map if the key is absent", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { volume: 0.5 });

    expect(merged.shortcuts).toEqual({});
  });

  // behavior: a legacy single-string override widens to a one-element list (AC-006, TC-009)
  it("should migrate a legacy single-string override to a one-element list", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": "Space", "next-video": "Mod+Right" },
    });

    expect(merged.shortcuts).toEqual({
      "toggle-play": ["Space"],
      "next-media": ["Mod+ArrowRight"],
    });
  });

  // behavior: a multi-binding list keeps every entry that normalizes (AC-005)
  it("should keep every valid entry in a multi-binding override", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": ["Space", "Mod+P"] },
    });

    expect(merged.shortcuts["toggle-play"]).toEqual(["Space", "Mod+P"]);
  });

  // behavior: an empty-array override is preserved (disabled action) (AC-005)
  it("should preserve an empty-array override as a disabled action", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": [] },
    });

    expect(merged.shortcuts["toggle-play"]).toEqual([]);
  });

  // behavior: a lower-case override is normalized on merge (AC-002)
  it("should normalize a valid override hotkey on merge", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": ["mod+p"] },
    });

    expect(merged.shortcuts["toggle-play"]).toEqual(["Mod+P"]);
  });

  // behavior: a non-string/array hotkey value is dropped (AC-002, TC-007, E-2)
  it("should drop a non-string shortcut value", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": 42, "toggle-mute": ["Mod+Shift+M"] },
    });

    expect(merged.shortcuts).not.toHaveProperty("toggle-play");
    expect(merged.shortcuts["toggle-mute"]).toEqual(["Mod+Shift+M"]);
  });

  // behavior: an unparseable hotkey string is dropped (AC-002, TC-007, E-4)
  it("should drop an invalid hotkey string", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { "toggle-play": ["bogus!!"], "toggle-mute": ["Mod+Shift+M"] },
    });

    expect(merged.shortcuts["toggle-play"]).toEqual([]);
    expect(merged.shortcuts["toggle-mute"]).toEqual(["Mod+Shift+M"]);
  });

  // behavior: an override for an unknown action id is dropped (AC-002, TC-007, E-3)
  it("should drop an override for an unknown action id", () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      shortcuts: { bogus: ["Mod+Q"], "toggle-play": ["Mod+P"] },
    });

    expect(merged.shortcuts).not.toHaveProperty("bogus");
    expect(merged.shortcuts["toggle-play"]).toEqual(["Mod+P"]);
  });
});

describe("mergeSettings windowFullscreen", () => {
  // behavior: the default window state is windowed (AC-001, TC-001)
  it("should default windowFullscreen to false", () => {
    expect(DEFAULT_SETTINGS.windowFullscreen).toBe(false);
  });

  // behavior: a persisted boolean round-trips (AC-001, TC-001)
  it("should keep a persisted windowFullscreen boolean", () => {
    expect(
      mergeSettings(DEFAULT_SETTINGS, { windowFullscreen: true })
        .windowFullscreen,
    ).toBe(true);
  });

  // behavior: a non-boolean value falls back to false (AC-001, TC-001)
  it("should fall back to false if windowFullscreen is not a boolean", () => {
    expect(
      mergeSettings(DEFAULT_SETTINGS, { windowFullscreen: "yes" })
        .windowFullscreen,
    ).toBe(false);
  });

  // behavior: an absent value falls back to false (AC-001, TC-001)
  it("should fall back to false if windowFullscreen is absent", () => {
    expect(mergeSettings(DEFAULT_SETTINGS, {}).windowFullscreen).toBe(false);
  });
});
