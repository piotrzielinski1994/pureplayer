import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// F1 Part B (pureplayer): the app toast system is the shared pureui sonner
// `Toaster`; the app's own ToastProvider is gone. Structural guards for a
// "use the shared module, delete the copy" refactor.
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

const sourceFiles = () =>
  [...walk("src"), ...walk(".storybook")].filter((file) =>
    /\.(ts|tsx)$/.test(file),
  );

const readJson = (file: string) =>
  JSON.parse(readFileSync(file, "utf8")) as {
    version?: string;
    dependencies?: Record<string, string>;
  };

describe("shared Toaster adoption (F1)", () => {
  // behavior: AC-011
  it("should have no app ToastProvider module or its test if the pureui Toaster is used", () => {
    expect(existsSync("src/components/ui/toast.tsx")).toBe(false);
    expect(existsSync("src/components/ui/__tests__/toast.test.tsx")).toBe(
      false,
    );
  });

  // behavior: AC-013 / TC-021
  it("should depend on pureui ^0.23.0 and sonner ^2.0.7 with one installed sonner copy", () => {
    const deps = readJson("package.json").dependencies ?? {};
    expect(deps["@pziel/pureui"]).toBe("^0.23.0");
    expect(deps.sonner).toBe("^2.0.7");
    expect(readJson("node_modules/sonner/package.json").version).toMatch(
      /^2\./,
    );
    expect(existsSync("node_modules/@pziel/pureui/node_modules/sonner")).toBe(
      false,
    );
  });

  // behavior: AC-014 / TC-022
  it("should not reference the app toast modules, ToastProvider, useToast or createHandleUpdateToastSink in app source", () => {
    expect(
      matching(
        sourceFiles(),
        /components\/ui\/(toast|sonner)|ToastProvider|useToast|createHandleUpdateToastSink/,
      ),
    ).toEqual([]);
  });

  // behavior: AC-016 / TC-024
  it("should name createSonnerUpdateToastSink and no ToastProvider or app sonner.tsx in the current docs", () => {
    expect(
      matching(
        currentDocs(),
        /createHandleUpdateToastSink|ToastProvider|ui\/sonner/,
      ),
    ).toEqual([]);
    expect(readFileSync("CLAUDE.md", "utf8")).toContain(
      "createSonnerUpdateToastSink",
    );
  });
});
