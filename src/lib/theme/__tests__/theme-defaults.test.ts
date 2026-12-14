/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_COLORS } from "@/lib/theme/theme-defaults";

// Stage 2 - Themes feature. theme-defaults.ts is the single source of truth for
// the built-in (non-sparse) color values. Light values mirror the canonical
// `:root`, dark mirror `.dark`. Those tokens live in
// @pziel/pureui/styles/theme.css (imported by src/index.css); read it off disk
// to cross-check (vitest mocks css imports to empty, so a normal import returns
// nothing; the file-local node reference keeps node types out of the app's
// tsconfig). PP's model is FLATTENED: DEFAULT_THEME_COLORS.light is a flat
// token->oklch map (no tokens/editor wrapper, no editor tokens - editor theming
// is out of scope).
const nodeRequire = createRequire(import.meta.url);
const indexCss = readFileSync(
  nodeRequire.resolve("@pziel/pureui/styles/theme.css"),
  "utf8",
);

// Pull a `--token: value;` declaration out of the `:root {...}` or `.dark {...}`
// block in index.css, whitespace-normalized.
function cssVar(block: ":root" | ".dark", token: string): string {
  const start = indexCss.indexOf(`${block} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  const body = indexCss.slice(start).split("}")[0];
  const match = body.match(new RegExp(`--${token}:\\s*([^;]+);`));
  expect(match).not.toBeNull();
  return (match![1] ?? "").trim();
}

const norm = (value: string): string => value.replace(/\s+/g, " ").trim();

describe("DEFAULT_THEME_COLORS app tokens", () => {
  // side-effect-contract: light values mirror index.css `:root` (AC-007).
  it("should mirror the index.css :root and .dark values for the light and dark defaults", () => {
    expect(norm(DEFAULT_THEME_COLORS.light.background)).toBe(
      norm(cssVar(":root", "background")),
    );
    expect(norm(DEFAULT_THEME_COLORS.light.primary)).toBe(
      norm(cssVar(":root", "primary")),
    );
    expect(norm(DEFAULT_THEME_COLORS.dark.background)).toBe(
      norm(cssVar(".dark", "background")),
    );
    expect(norm(DEFAULT_THEME_COLORS.dark.border)).toBe(
      norm(cssVar(".dark", "border")),
    );
  });
});

// behavior: R5 AC-007 / TC-011 - the flat map is derived from pureui's defaults;
// the token catalog itself (APP_TOKENS) is imported from pureui, not re-declared here.
describe("DEFAULT_THEME_COLORS from pureui", () => {
  it("should export only a flat DEFAULT_THEME_COLORS equal to the pureui defaults if pureui owns the catalog", async () => {
    const pureui = await import("@pziel/pureui");
    const appDefaults = await import("@/lib/theme/theme-defaults");

    expect(Object.keys(appDefaults)).toEqual(["DEFAULT_THEME_COLORS"]);
    expect(Object.keys(DEFAULT_THEME_COLORS.light)).toHaveLength(18);
    expect(DEFAULT_THEME_COLORS.light).not.toHaveProperty("tokens");
    expect(DEFAULT_THEME_COLORS.light).toEqual(
      pureui.DEFAULT_THEME_COLORS.light.tokens,
    );
    expect(DEFAULT_THEME_COLORS.dark).toEqual(
      pureui.DEFAULT_THEME_COLORS.dark.tokens,
    );
  });
});
