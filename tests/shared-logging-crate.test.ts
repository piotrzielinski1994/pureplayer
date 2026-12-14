import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// R2 Part B (pureplayer): logging setup lives in the shared `pure-logging`
// crate; the app keeps only its LogConfig const and a thin init wrapper.
const read = (file: string) => readFileSync(file, "utf8");

const mainDependencies = (manifest: string) => {
  const start = manifest.indexOf("[dependencies]");
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = manifest.slice(start + "[dependencies]".length);
  const end = rest.search(/^\[/m);
  return end === -1 ? rest : rest.slice(0, end);
};

describe("shared pure-logging crate adoption (R2)", () => {
  // behavior: AC-008 / TC-009
  it("should depend on pure-logging at tag pure-logging-v0.1.0 for all platforms and drop chrono", () => {
    const deps = mainDependencies(read("src-tauri/Cargo.toml"));
    expect(deps).toMatch(
      /^pure-logging\s*=\s*\{[^}]*git\s*=\s*"https:\/\/github\.com\/piotrzielinski1994\/pureui"[^}]*tag\s*=\s*"pure-logging-v0\.1\.0"/m,
    );
    expect(deps).toMatch(/^tauri-plugin-log\s*=/m);
    expect(read("src-tauri/Cargo.toml")).not.toMatch(/^chrono\s*=/m);
    expect(read("src-tauri/Cargo.lock")).toMatch(/^name = "pure-logging"$/m);
  });

  // behavior: AC-009 / TC-010
  it("should keep only a LogConfig const and an init wrapper in logging.rs if the crate owns the setup", () => {
    const logging = read("src-tauri/src/logging.rs");
    expect(logging).not.toMatch(
      /fn launch_log_name|fn current_launch_log_name|Builder::new|match level/,
    );
    expect(
      logging.match(/const LOGGING:\s*pure_logging::LogConfig\b/g) ?? [],
    ).toHaveLength(1);
    expect(logging).toMatch(/pub fn init\b[\s\S]*pure_logging::init\(/);
    expect(logging).not.toMatch(/fn log_message\b/);
    expect(read("src-tauri/src/lib.rs")).toContain(
      "logging::init(app.handle())",
    );
  });

  // behavior: AC-013 / TC-016
  it("should name pure-logging and the LogConfig const in CLAUDE.md", () => {
    const claude = read("CLAUDE.md");
    expect(claude).toContain("pure-logging");
    expect(claude).toContain("LogConfig");
  });
});
