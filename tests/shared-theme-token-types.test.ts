import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// R5 Part B (pureplayer): settings.ts declares no token-name union and re-exports
// pureui's AppTokenName, so every importer of @/lib/settings/settings is unchanged.
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(`${dir}/${entry.name}`)
      : [`${dir}/${entry.name}`],
  );
}

// True when settings.ts re-exports `name` from pureui, either directly
// (`export type { X } from "@pziel/pureui"`) or via an import + `export type { X }`.
const reExportsFromPureui = (source: string, name: string) => {
  const direct = new RegExp(
    `export type \\{[^}]*\\b${name}\\b[^}]*\\} from "@pziel/pureui"`,
  );
  const imported = new RegExp(
    `import (type )?\\{[^}]*\\b(type )?${name}\\b[^}]*\\} from "@pziel/pureui"`,
  );
  const exported = new RegExp(`export (type )?\\{[^}]*\\b${name}\\b[^}]*\\};`);
  return (
    direct.test(source) || (imported.test(source) && exported.test(source))
  );
};

describe("pureui token-name types (R5)", () => {
  // behavior: R5 AC-008 / TC-012
  it("should declare no AppTokenName or EditorTokenName type in src and re-export AppTokenName from pureui in settings.ts", () => {
    const declaration = /^export type (AppTokenName|EditorTokenName) =/m;
    const declaring = walk("src").filter(
      (file) =>
        /\.(ts|tsx)$/.test(file) &&
        declaration.test(readFileSync(file, "utf8")),
    );
    expect(declaring).toEqual([]);

    const settings = readFileSync("src/lib/settings/settings.ts", "utf8");
    expect(reExportsFromPureui(settings, "AppTokenName")).toBe(true);
  });
});
