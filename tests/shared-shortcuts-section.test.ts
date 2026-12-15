import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// R10 (pureplayer): Settings renders the pureui ShortcutsSection; the app's own
// single-binding row and section are gone.
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(`${dir}/${entry.name}`)
      : [`${dir}/${entry.name}`],
  );
}

const sourceFiles = (...dirs: string[]) =>
  dirs.flatMap(walk).filter((file) => /\.(ts|tsx)$/.test(file));

const matching = (files: string[], pattern: RegExp) =>
  files.filter((file) => pattern.test(readFileSync(file, "utf8")));

describe("shared ShortcutsSection adoption (R10)", () => {
  // behavior: AC-002 / TC-011
  it("should have no app shortcut row, section, their stories or test if the pureui section is used", () => {
    for (const file of [
      "src/components/settings/shortcut-row.tsx",
      "src/components/settings/shortcut-row.stories.tsx",
      "src/components/settings/shortcuts-section.tsx",
      "src/components/settings/shortcuts-section.stories.tsx",
      "src/components/settings/__tests__/shortcuts-section.test.tsx",
    ]) {
      expect(existsSync(file), file).toBe(false);
    }
  });

  // behavior: AC-002 / TC-011
  it("should not import the app shortcut modules or name saveShortcut in app source", () => {
    expect(
      matching(
        sourceFiles("src", "tests"),
        /@\/components\/settings\/shortcut(-row|s-section)/,
      ),
    ).toEqual([]);
    expect(matching(sourceFiles("src"), /saveShortcut/)).toEqual([]);
  });
});
