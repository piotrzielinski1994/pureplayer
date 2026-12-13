import { describe, expect, it } from "vitest";
import type { ThemeColorOverrides } from "@/lib/settings/settings";
import { applyThemeVars } from "@/lib/theme/apply-vars";

// Stage 2 - Themes feature. apply-vars.ts is pure-ish: applyThemeVars(el, mode,
// overrides) sets an inline CSS var (e.g. --primary) on el.style for each provided
// app token and CLEARS any app-token var not present in `overrides` (so a
// previously applied override is removed on a mode/colors change). The var name
// for a hyphenated token (`card-foreground`) is the dashed `--card-foreground`.
// PP model is FLATTENED: `overrides` is a flat token->oklch map. We assert via
// el.style.getPropertyValue(...) on a detached element.

const tokens = (partial: ThemeColorOverrides): ThemeColorOverrides => partial;

describe("applyThemeVars", () => {
  // AC-005 - side-effect-contract: an overridden app token sets its inline var.
  it("should set --primary inline if primary is overridden", () => {
    const el = document.createElement("div");

    applyThemeVars(el, "light", tokens({ primary: "oklch(0.55 0.22 27)" }));

    expect(el.style.getPropertyValue("--primary").trim()).toBe(
      "oklch(0.55 0.22 27)",
    );
  });

  // AC-008 / spec §5.5 - side-effect-contract: clearing on a colors change. A var
  // set on a previous call must be removed when a later call omits that token.
  it("should clear a previously-set --primary if the next colors omit it", () => {
    const el = document.createElement("div");

    applyThemeVars(el, "light", tokens({ primary: "oklch(0.55 0.22 27)" }));
    expect(el.style.getPropertyValue("--primary").trim()).toBe(
      "oklch(0.55 0.22 27)",
    );

    // re-apply with NO overrides -> the stale --primary must be removed.
    applyThemeVars(el, "dark", tokens({}));

    expect(el.style.getPropertyValue("--primary").trim()).toBe("");
  });

  // AC-007 / spec §5.5 - side-effect-contract: only the provided tokens are set;
  // the rest of the app-token vars stay clear (no stray vars leak in).
  it("should not set an inline var for a token that is not overridden", () => {
    const el = document.createElement("div");

    applyThemeVars(el, "light", tokens({ primary: "oklch(0.55 0.22 27)" }));

    expect(el.style.getPropertyValue("--background").trim()).toBe("");
    expect(el.style.getPropertyValue("--foreground").trim()).toBe("");
  });
});
