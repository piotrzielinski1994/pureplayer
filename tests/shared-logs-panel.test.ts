import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// F2 Part B (pureplayer): the Logs viewer and the log stream port come from
// pureui (`LogsPanel` parts, `createPluginLogStream`); the app copies are gone.
function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(`${dir}/${entry.name}`)
      : [`${dir}/${entry.name}`],
  );
}

// Current docs only: feature history, the ADR log and learnings keep old names.
const isHistory = (file: string) =>
  file.startsWith("docs/features/") ||
  file === "docs/adr.md" ||
  file === "docs/learnings.md";

const currentDocs = () => [
  "README.md",
  "CLAUDE.md",
  ...walk("docs").filter((file) => file.endsWith(".md") && !isHistory(file)),
];

const matching = (files: string[], pattern: RegExp) =>
  files.filter((file) => pattern.test(readFileSync(file, "utf8")));

const SELF = "tests/shared-logs-panel.test.ts";

const sectionOf = (markdown: string, heading: string) => {
  const start = markdown.indexOf(`## ${heading}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = markdown.slice(start + 3);
  const end = rest.indexOf("\n## ");
  return end === -1 ? rest : rest.slice(0, end);
};

describe("shared LogsPanel adoption (F2)", () => {
  // behavior: AC-017 / TC-024
  it("should have no app log stream module or app log viewer pieces in src and tests if pureui owns them", () => {
    expect(existsSync("src/lib/logging/log-stream.ts")).toBe(false);
    const files = [...walk("src"), ...walk("tests")].filter(
      (file) => /\.(ts|tsx)$/.test(file) && file !== SELF,
    );
    expect(
      matching(
        files,
        /LogLineRow|LogSearchInput|LEVEL_BADGE_CLASS|SEARCH_SEGMENT_CLASS|createTauriLogStream|lib\/logging\/log-stream(?!-for-env)/,
      ),
    ).toEqual([]);
  });

  // behavior: AC-018 / TC-025
  it("should depend on pureui ^0.25.0 and point the docs at LogsPanel and createPluginLogStream", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies["@pziel/pureui"]).toBe("^0.25.0");
    expect(
      matching(currentDocs(), /createTauriLogStream|log-stream\.ts/),
    ).toEqual([]);
    const section = sectionOf(
      readFileSync("CLAUDE.md", "utf8"),
      "Updater and log search",
    );
    expect(section).toContain("LogsPanel");
    expect(section).toContain("createPluginLogStream");
  });
});
