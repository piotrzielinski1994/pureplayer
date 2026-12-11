# 20261211210957-macos-mpv-only | Plan

## Task Breakdown

1. Backend: `src-tauri/src/mpv_macos.rs` - load libmpv, core + event client, OpenGL render
   context, `CAOpenGLLayer` subclass under the `WKWebView`, `mpv_mac_*` commands (init, command,
   set/get property, margins, invert, destroy). Registered in `lib.rs`; stubs on other OSes.
2. Frontend: `src/lib/mpv.ts` picks the macOS backend via `isMacOS()` (`src/lib/platform.ts`);
   `hasFfmpegFallback()` is false on macOS.
3. Bundle: `src-tauri/tauri.macos.conf.json` - `externalBin: []`, the 18 dylibs in
   `bundle.macOS.frameworks`. `prewarm_sidecars` skipped on macOS. `link-sidecars.mjs` runs on Linux only.
4. Fetch + CI: `scripts/fetch-libmpv.sh macos` (rpath `@loader_path` + ad hoc re-sign);
   `release.yml` macOS step.
5. Docs: README, CLAUDE.md Playback, ADR row.

## Execution Order

1 -> 2 -> 3 -> 4 -> 5 -> `cargo check` for `aarch64`/`x86_64-apple-darwin` -> Windows
`npm run tauri:fast` (non-macOS stubs compile) -> user runs TC-001..TC-003 on macOS.

## File Changes

- `src-tauri/src/mpv_macos.rs` (new), `src-tauri/src/lib.rs`, `src-tauri/src/media.rs`, `src-tauri/Cargo.toml`
- `src-tauri/tauri.macos.conf.json` (new)
- `src/lib/mpv.ts`, `src/lib/platform.ts`
- `scripts/fetch-libmpv.sh`, `scripts/link-sidecars.mjs`, `.github/workflows/release.yml`
- `README.md`, `CLAUDE.md`, `docs/adr.md`

## Acceptance Verification

- AC-001: `ls src-tauri/target/Frameworks`, no `ffmpeg` in `target/release`.
- AC-002..AC-004: TC-001..TC-003 on macOS (manual, user).
- AC-005: `fetch-libmpv.sh` checksum, `release.yml` diff.
