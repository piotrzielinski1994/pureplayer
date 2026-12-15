import { describe, expect, it } from "vitest";
import type { FullThemeColors, ThemeColors } from "@/lib/settings/settings";
import { applyDefaults, diffOverrides } from "@/lib/theme/overrides";

// Stage 2 - Themes feature. overrides.ts is pure:
//  - applyDefaults(sparse, defaults) -> the FULL effective set (defaults with the
//    sparse overrides layered on top), used to seed the editor + apply to the DOM.
//  - diffOverrides(edited, defaults) -> the SPARSE diff (only entries differing
//    from the default; whitespace-insensitive oklch compare), so an un-customized
//    token tracks the built-in default and editing a token back to default drops
//    it (AC-007 / AC-008 sparse-store = per-token reset).
// Round-trip: diffOverrides(applyDefaults(x, d), d) deep-equals x.
// PP model is FLATTENED: a mode's overrides are a flat token->oklch map (no
// tokens/editor wrapper, no editor tokens).

// A small, self-contained defaults table (not the real one) so the test pins the
// pure layering/diff behavior, not the canonical values.
const DEFAULTS: FullThemeColors = {
  light: {
    background: "oklch(1 0 0)",
    foreground: "oklch(0.145 0 0)",
    primary: "oklch(0.205 0 0)",
  },
  dark: {
    background: "oklch(0.145 0 0)",
    foreground: "oklch(0.985 0 0)",
    primary: "oklch(0.922 0 0)",
  },
} as unknown as FullThemeColors;

describe("applyDefaults", () => {
  // AC-005 - behavior: an overridden token wins; the others fall back to default.
  it("should layer a sparse override over the defaults", () => {
    const sparse: ThemeColors = {
      light: { primary: "oklch(0.55 0.22 27)" },
      dark: {},
    };

    const effective = applyDefaults(sparse, DEFAULTS);

    expect(effective.light.primary).toBe("oklch(0.55 0.22 27)");
    expect(effective.light.background).toBe(DEFAULTS.light.background);
    expect(effective.light.foreground).toBe(DEFAULTS.light.foreground);
  });
});

describe("diffOverrides", () => {
  // AC-007 - behavior: only entries differing from the default are kept.
  it("should keep only the tokens that differ from the default", () => {
    const edited = applyDefaults(
      { light: { primary: "oklch(0.55 0.22 27)" }, dark: {} },
      DEFAULTS,
    );

    const diff = diffOverrides(edited, DEFAULTS);

    expect(diff.light).toEqual({ primary: "oklch(0.55 0.22 27)" });
    expect(diff.light.background).toBeUndefined();
    expect(diff.dark).toEqual({});
  });

  // AC-008 - behavior: whitespace-insensitive compare treats spacing variants as
  // equal (so a re-formatted-but-equal value is treated as a reset, not a diff).
  it("should treat a whitespace-only variant of the default as equal and drop it", () => {
    const edited: ThemeColors = {
      // default is "oklch(1 0 0)"; same value with extra spaces must be dropped.
      light: { background: "oklch(1  0   0)" },
      dark: {},
    };

    const diff = diffOverrides(edited, DEFAULTS);

    expect(diff.light.background).toBeUndefined();
  });
});

describe("diffOverrides / applyDefaults round-trip", () => {
  // AC-007, AC-008 - behavior: diff(apply(x, d), d) deep-equals x for a
  // representative sparse x spanning tokens in both modes.
  it("should round-trip a representative sparse override set", () => {
    const sparse: ThemeColors = {
      light: { primary: "oklch(0.55 0.22 27)" },
      dark: { background: "oklch(0.12 0 0)" },
    };

    const roundTripped = diffOverrides(
      applyDefaults(sparse, DEFAULTS),
      DEFAULTS,
    );

    expect(roundTripped).toEqual(sparse);
  });

  it("should drop an unknown token key from the diff", () => {
    const edited = {
      light: {
        primary: "oklch(0.55 0.22 27)",
        "legacy-token": "oklch(0.42 0 0)",
      },
      dark: {},
    } as unknown as ThemeColors;

    expect(diffOverrides(edited, DEFAULTS)).toEqual({
      light: { primary: "oklch(0.55 0.22 27)" },
      dark: {},
    });
  });
});
