import { describe, expect, it } from "vitest";
import { parseLogLine } from "@/lib/logging/log-line";
// F2 - pure structured search over parsed LogLines. Tokenizes a `field:value` / bare query
// (double-quotes allow spaces in a value), matches case-insensitive substring per field, AND-combined.
import { filterLogLines, highlightLogSearch } from "@/lib/logging/log-search";

// A small fixture spanning the shapes/levels the filter must discriminate, using pureplayer's OWN
// emitted kv keys (path/container/v/a/swap_id/source/code).
const prepareMkv = parseLogLine(
  "[2026-08-15T09:00:00Z][INFO] prepare_media path=/tmp/x.mkv container=matroska v=h264 a=aac",
  3,
);
const prepareMp4 = parseLogLine(
  "[2026-08-15T09:00:00Z][INFO] prepare_media path=/tmp/y.mp4 container=mp4 v=h264 a=aac",
  3,
);
const failWebm = parseLogLine(
  "[2026-08-15T09:00:00Z][ERROR] prepare_media failed: no audio or video stream (or bundled ffmpeg failed) path=/tmp/x.webm",
  5,
);
const bgFail = parseLogLine(
  "[2026-08-15T09:00:00Z][ERROR] bg audio re-encode failed swap_id=42 source=/tmp/swapped.m4a",
  5,
);
const remuxErr = parseLogLine(
  "[2026-08-15T09:00:00Z][ERROR] prepare_media remux failed code=Some(1) path=/tmp/z.avi",
  5,
);
const withUnknownField = parseLogLine(
  "[2026-08-15T09:00:00Z][INFO] prepare_media frob:bar path=/tmp/frob.mkv",
  3,
);

const lines = [
  prepareMkv,
  prepareMp4,
  failWebm,
  bgFail,
  remuxErr,
  withUnknownField,
];

describe("filterLogLines - field tokens (AC-005)", () => {
  // behavior: level:error returns only the error lines.
  it("should return only error lines for level:error", () => {
    expect(filterLogLines(lines, "level:error")).toEqual([
      failWebm,
      bgFail,
      remuxErr,
    ]);
  });

  // behavior: path:/tmp/x.mkv matches the kv path by case-insensitive substring (TC-006).
  it("should match the path kv by case-insensitive substring", () => {
    expect(filterLogLines(lines, "path:/tmp/x.mkv")).toEqual([prepareMkv]);
    expect(filterLogLines(lines, "path:/TMP/X.MKV")).toEqual([prepareMkv]);
    expect(filterLogLines(lines, "path:/tmp")).toEqual([
      prepareMkv,
      prepareMp4,
      failWebm,
      remuxErr,
      withUnknownField,
    ]);
  });
});

describe("filterLogLines - combining and empties (AC-005)", () => {
  // behavior: an empty query returns every line.
  it("should return all lines for an empty query", () => {
    expect(filterLogLines(lines, "")).toEqual(lines);
  });
});

describe("filterLogLines - bare terms and unknown fields (AC-005)", () => {
  // behavior: a bare term is a case-insensitive substring match on the whole raw line (TC-006).
  it("should match a bare term as a case-insensitive substring of raw", () => {
    expect(filterLogLines(lines, "swap_id")).toEqual([bgFail]);
    expect(filterLogLines(lines, "MATROSKA")).toEqual([prepareMkv]);
  });

  // behavior: an unknown field prefix makes the WHOLE token a bare term matched on raw, so a
  // `frob:bar` query matches the line whose raw contains the literal "frob:bar" (TC-007).
  it("should treat an unknown field prefix as a bare term on raw", () => {
    expect(filterLogLines(lines, "frob:bar")).toEqual([withUnknownField]);
    expect(filterLogLines(lines, "nope:whatever")).toEqual([]);
  });
});

describe("filterLogLines - KV_FIELDS (AC-005)", () => {
  // behavior: a known kv key prefix matches its field directly (code / swap_id / source).
  it("should match swap_id/source/code kv fields directly", () => {
    expect(filterLogLines(lines, "swap_id:42")).toEqual([bgFail]);
    expect(filterLogLines(lines, "source:/tmp/swapped")).toEqual([bgFail]);
    expect(filterLogLines(lines, "code:Some(1)")).toEqual([remuxErr]);
  });
});

describe("highlightLogSearch (AC-005)", () => {
  // behavior: an empty query yields no segments.
  it("should return no segments for an empty query", () => {
    expect(highlightLogSearch("")).toEqual([]);
  });

  // behavior: whitespace between terms is preserved verbatim as a plain segment (overlay aligns).
  it("should preserve whitespace verbatim and tag bare terms as plain", () => {
    expect(highlightLogSearch("path:/tmp/x.mkv mkv")).toEqual([
      { text: "path:", kind: "key" },
      { text: "/tmp/x.mkv", kind: "value" },
      { text: " ", kind: "plain" },
      { text: "mkv", kind: "plain" },
    ]);
  });
});
