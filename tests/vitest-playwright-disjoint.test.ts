import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../playwright.config";

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(`${dir}/${entry.name}`)
      : [`${dir}/${entry.name}`],
  );
}

const testMatch = config.testMatch as RegExp;
const vitestSpecs = [...walk("tests"), ...walk("src")].filter((file) =>
  /\.(test|spec)\.(ts|tsx)$/.test(file),
);

describe("vitest/playwright disjointness (AC-013 / TC-014)", () => {
  it("should have vitest specs that playwright never picks up", () => {
    expect(vitestSpecs.length).toBeGreaterThan(0);
    for (const file of vitestSpecs) {
      expect(testMatch.test(file), file).toBe(false);
    }
  });
});
