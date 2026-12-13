import { describe, expect, it } from "vitest";

// F2 - pure parser for the Logs panel. Turns a pre-formatted plugin message
// (`[ts][LEVEL] msg`) + an optional numeric plugin level into a structured LogLine.
import { parseLogLine } from "@/lib/logging/log-line";

// Real shapes the pureplayer backend emits (media.rs prepare_media / bg audio / remux),
// exactly as tauri-plugin-log delivers them in the `message` field.
const PREPARE_OK =
  "[2026-08-15T09:00:00Z][INFO] prepare_media path=/tmp/x.mkv container=matroska v=h264 a=aac";
const PREPARE_FAIL =
  "[2026-08-15T09:00:00Z][ERROR] prepare_media failed: no audio or video stream (or bundled ffmpeg failed) path=/tmp/x.webm";

const TS = "2026-08-15T09:00:00Z";

describe("parseLogLine - pureplayer media shapes (AC-003)", () => {
  // behavior: a prepare_media line splits into timestamp/level/message + the pureplayer kv
  // keys (TC-003).
  it("should parse a prepare-ok line into timestamp, info level, message and kv", () => {
    const line = parseLogLine(PREPARE_OK, 3);

    expect(line.raw).toBe(PREPARE_OK);
    expect(line.timestamp).toBe(TS);
    expect(line.level).toBe("info");
    expect(line.message).toBe(
      "prepare_media path=/tmp/x.mkv container=matroska v=h264 a=aac",
    );
    expect(line.kv).toEqual({
      path: "/tmp/x.mkv",
      container: "matroska",
      v: "h264",
      a: "aac",
    });
  });

  // behavior: a space-bearing error tail stays in `message` while `kv.path` still parses (TC-004).
  it("should parse an error line keeping the failure tail in message, not kv, with path still parsed", () => {
    const line = parseLogLine(PREPARE_FAIL, 5);

    expect(line.timestamp).toBe(TS);
    expect(line.level).toBe("error");
    expect(line.message).toContain("no audio or video stream");
    expect(line.message).toContain("path=/tmp/x.webm");
    expect(line.kv).toEqual({ path: "/tmp/x.webm" });
    expect(line.kv).not.toHaveProperty("audio");
    expect(line.kv).not.toHaveProperty("stream");
    expect(line.kv).not.toHaveProperty("failed");
  });
});

describe("parseLogLine - unparseable fallback (AC-006)", () => {
  it("should fall back to an info line with raw message and empty kv when the shape does not match", () => {
    const raw = "raw noise without prefix";
    const line = parseLogLine(raw);

    expect(line).toEqual({
      raw,
      timestamp: "",
      level: "info",
      message: raw,
      kv: {},
    });
  });
});

describe("parseLogLine - level source precedence (AC-003)", () => {
  // behavior: the numeric plugin level wins over the [LEVEL] token (INFO token + numeric 5 -> error).
  it("should take the level from the numeric plugin level over the token", () => {
    expect(parseLogLine(PREPARE_OK, 5).level).toBe("error");
  });

  // behavior: with no numeric level, the [LEVEL] token is used.
  it("should take the level from the [LEVEL] token when no numeric level is given", () => {
    expect(parseLogLine(PREPARE_FAIL).level).toBe("error");
    expect(
      parseLogLine(
        "[2026-08-15T09:00:00Z][WARN] prepare_media slow path=/tmp/x.mkv",
      ).level,
    ).toBe("warn");
  });
});
