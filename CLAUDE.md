# pureplayer

Read CLAUDE.local.md first — its rules override this file.

Briefing for Claude Code. Read [README.md](README.md) first - setup, commands, repo layout. This file lists conventions and the non-obvious bits not visible from reading individual files.

## Shell: this is a Windows checkout

Check where the repo lives before running anything. A path under `/mnt/c/...` (plus `$OS_TYPE=windows`) means the toolchain - Node, npm, cargo, tauri - is the Windows one. Run every command except `git` through PowerShell, never WSL bash: WSL tools on `/mnt/c` cross the slow WSL-Windows filesystem bridge. Single-quote the `-Command` text (in double quotes bash expands `$env` to nothing); `powershell.exe` starts in the current repo dir:

```bash
powershell.exe -NoProfile -Command '$env:PATH="$env:LOCALAPPDATA\mise\shims;"+$env:PATH; npm run tauri:fast'
```

Node, npm and cargo come from mise on Windows - a bare `powershell.exe` has no PATH entry for them, hence the prepend.

A build started from WSL produces a Linux binary (`src-tauri/target/release/pureplayer`, own settings dir under `~/.local/share/...`) - a different app the user does not run, so it never verifies their UI.

## Rebuild after every change

After any code change, run `npm run tauri:fast` (`tauri build --no-bundle`) with the PowerShell command above, so the user can launch the real `.exe`. `tauri:fast` first links the ffmpeg/ffprobe sidecars into `src-tauri/target/release/` (`scripts/link-sidecars.mjs`) - the bare binary resolves them next to itself, so skipping that step breaks playback with "bundled ffmpeg failed". Do not call the work done before the build passes.

## Communication

- Keep replies short and to the point. No filler, no pleasantries, no recap of what the user just said.
- Status updates fit in one or two sentences.

## UI / design

- Read [docs/design.md](docs/design.md) before any UI change - it's the visual contract, shared verbatim with the `requi` and `dbui` repos to keep all three consistent. Key rule: **no rounded corners anywhere** (`--radius` and every `--radius-*` pinned to `0rem` in `index.css`); don't raise them or add `rounded-full` / `rounded-xs` / `rounded-[..]` (token-based `rounded-{sm,md,lg}` resolve to 0 so are tolerated, but prefer stripping). Buttons in a thin bar (the transport bar) fill the bar's full height, square, divided by a 1px border - not floating chips with their own height/padding (see `transport-bar.tsx` `BAR_BUTTON`).
- Keep design.md in sync with `requi`/`dbui` when the shared contract changes; pureplayer-only rules can be added but mark them as such.

## Logging (mandatory)

- Every action - a button, shortcut, menu item, drop, window change, backend command - gets a log line when it is added or extended, in the SAME change. No action ships unlogged.
- Frontend: `import { log } from "@/lib/logging/log"` then `log.info("area: what happened")` (`debug`/`warn`/`error` for those levels). It forwards to tauri-plugin-log, so the line lands in the per-launch log file and the in-app Logs panel; outside Tauri it goes to the console. Include the identifiers that matter (path, name, count, seconds) as `key=value` so the Logs search can filter them.
- Rust: `log::info!` / `warn!` / `error!` in every `#[tauri::command]` and every long-running step (spawn, process exit, file write, network fetch). Log outcomes AND failure branches, never just the happy path.
- Prefix the message with the area (`playback:`, `playlist:`, `layout:`, `settings:`, `update:`, `hls:`, `mpv:`, `app:`) so lines group in the panel.
- High-frequency loops (`timeupdate` progress reports, pointer-move scrubbing, per-request serving) stay at `debug` or are logged only when state is actually written, so the log file stays readable.

## Updater and log search

- The delta updater and log-line parsing/search come from pureui: TS `createTauriUpdateController` (the noop/delta pick over `createDeltaUpdateController`), `createSonnerUpdateToastSink`, `parseLogLine`, `filterLogLines`, the `LogsPanel` parts and the `createPluginLogStream` / `useLogStream` log stream from `@pziel/pureui`; Rust check/install from the `pure-delta-update` crate (git dependency pinned to a `pure-delta-update-vX.Y.Z` tag in `src-tauri/Cargo.toml`). Change that behaviour THERE. pureplayer keeps only its glue: the Tauri `isTauri`/`invoke`/`listen`/`relaunch` deps + the `update: ` log prefix in `src/lib/updater/update-controller-for-env.ts`, the `UpdaterConfig` const + two `#[tauri::command]` wrappers in `src-tauri/src/delta_update.rs`, and the log-search `KV_FIELDS` in `logs-panel.tsx` (add a key there when the backend starts emitting it). pureui's `crates/pure-patchgen` (run by the `tauri-release.yml` `deltas` job) writes the `deltas.json` the crate reads, so a schema change lands in pureui only.
- Rust logging setup (per-launch `pureplayer-<YYYYMMDDHHMMSS>.log`, Stdout/LogDir/Webview targets, levels) comes from the `pure-logging` crate (git dependency pinned to a `pure-logging-vX.Y.Z` tag in `src-tauri/Cargo.toml`). Change that behaviour THERE. `src-tauri/src/logging.rs` keeps only the `LOGGING` `LogConfig` const (app name, `module_path!()` target, `webview` debug target) and the thin `init` / `read_launch_log` wrappers (the `read_launch_log` command feeds the Logs panel the launch log history through `createLogStreamForEnv` in `src/lib/logging/log-stream-for-env.ts`).

## Playback (pureplayer-only)

- Every file is played through a **native `mpv` window** (`useMpv = mpvAvailable`); the ffmpeg + `<video>` path is only the fallback when mpv fails to start. The `<video>` CSS (rotate/fit/zoom/invert) does not reach the mpv picture, so each viewport transform also needs an mpv equivalent (`mpvSetTransform`, `mpvSetInvertColors`), and status text for changes with no HTML overlay (track change, invert) goes through mpv OSD (`mpvShowText`). A React overlay above the mpv window IS visible (the top-right corner overlay proves it), so never duplicate one in the OSD: mpv `show-text` ignores `{\an9}` and always draws at the window's top-left, where the sidebar covers it. Never disable the mpv path to "fix" an overlay - forcing ffmpeg to transcode large files burns ~50% CPU and kills playback performance.
- The player (workspace + viewport) is mounted ONCE by the root layout - `src/app/player-page.tsx`, rendered from `routes/__root.tsx`; the `/` route renders nothing and every other route (Settings) paints over it with `absolute inset-0 z-50`. Never move the player back into a route component: navigating to Settings would unmount it, and since the native mpv window keeps decoding on its own (the audio kept playing) but cannot re-attach to a fresh webview tree, the picture stayed gone after Back. Same reason `Workspace` takes `hotkeysEnabled` - a covered player must not keep firing its window hotkeys behind Settings.
- **Window fullscreen persistence** (ported from `purequery`): `Settings.windowFullscreen` in `settings.json`; the pureui `WindowFullscreenSync` (mounted by `WindowFullscreenSettingsSync` in `src/routes/__root.tsx`, inside `AppProviders` > `SettingsProvider`) restores a saved fullscreen on launch (a saved `false` never forces windowed) and saves each runtime flip; the controller is `createWindowController` (`src/lib/window/window-controller.ts`) under `isTauri()`, else the pureui noop. `tauri.ts` `toggleFullscreen` / `watchFullscreen` stay the toggle and the immersive-chrome + focus re-arm watcher; the immersive chrome and mini player stay session-only.
- The Windows and macOS builds have no ffmpeg fallback: `tauri.windows.conf.json` / `tauri.macos.conf.json` drop the sidecars and bundle libmpv instead, and `hasFfmpegFallback()` (`src/lib/platform.ts`) makes the viewport show the error state when mpv fails. Never call `prepareMediaUrl` or a sidecar on a Windows or macOS path.
- macOS does not use tauri-plugin-libmpv: mpv has no `--wid` embedding on macOS, so `src-tauri/src/mpv_macos.rs` drives libmpv through the render API into a `CAOpenGLLayer` view inserted UNDER the `WKWebView` (whose background it turns off), exposing `mpv_mac_*` commands and the plugin's `mpv-event-<label>` events; `src/lib/mpv.ts` picks that backend when `isMacOS()`. The macOS libmpv build (media-kit) has no libavfilter filters, so invert is a GLSL user shader (`mpv_mac_set_invert`), not `vf=negate`.

## Environment (Windows repo, read first)

- This repo lives on a Windows drive and is edited from WSL, but **ALL commands except `git` (install, build, test, lint, typecheck, tauri) must run in PowerShell on Windows - never in WSL/Ubuntu.** WSL runs overwrite `node_modules` with Linux binaries and break Windows tooling; `npm ci`/`npm install`/builds/tests in WSL have already broken the tree multiple times.
- Only release builds are tested - never debug builds. Iterating and final verification are both `npm run tauri:fast` (release, no-bundle); never `npm run tauri build` - the Desktop symlinks point at the bare binary, not at a bundle.
- If a WSL run broke `node_modules`, restore with `npm install` in PowerShell.
- The build target is the host OS: Windows `.exe` from Windows, Linux bundle from WSL/Linux - say which one you built.

## Learning from conversation

If during a session you learn something project-specific that future-you would otherwise have to re-derive - a non-obvious convention the user prefers, a constraint that bit us, a gotcha worth recording - append it to [docs/learnings.md](docs/learnings.md). Examples: formatting rules the user repeated, gotchas that broke a hook/CI, naming conventions enforced via review.

For architectural trade-offs (significant, costly-to-reverse, or contested choices) use [docs/adr.md](docs/adr.md) instead - that's a separate log.

Don't add: one-off task context, debugging notes, things obvious from the code itself, or anything that would fit better in [README.md](README.md). Don't ask permission for small additions - just keep the file tight and the diff visible in the next commit.

## Features

- Each feature lives in its own folder: `docs/features/<timestamp>-<slug>/`.
  - `<timestamp>` = `YYYYMMDDHHMMSS` (creation time). `<slug>` = short kebab-case name.
  - Example: `docs/features/20260618193518-bootstrap/`.
- Every feature folder holds two files:
  - `spec.md` - what + why. Follows the spec template structure (overview, acceptance criteria, user test cases, data model, edge cases, dependencies).
  - `plan.md` - how. Follows the plan template structure (task breakdown, execution order, file changes, acceptance verification).
- Adding a new feature:
  1. Create the folder with current timestamp + slug.
  2. Write `spec.md` first. Get it approved before planning.
  3. Write `plan.md` from the approved spec.
  4. Log any significant choices made while specing to [docs/adr.md](docs/adr.md).
- Branch naming: when working on a feature (not a quick fix), the branch name must match the feature's folder name under `docs/features/` exactly (e.g. folder `20260618223203-layout` -> branch `20260618223203-layout`). Quick fixes are exempt.

## Architectural Decisions

- Log only significant, costly-to-reverse or contested decisions to [docs/adr.md](docs/adr.md).
- Significant = changes architecture/data model, hard to undo later, or had real alternatives debated. NOT routine config (script aliases, package manager, default lib options).

## Before committing

- Rebuild the app after every code change, not just the tests: `npm run tauri:fast` so the change is proven to compile in the real app. Passing `cargo test` / `npm test` is not enough. Run it in PowerShell on Windows - see **Environment (Windows repo, read first)**; never in WSL. The build target is the host OS - a Windows `.exe` is built on Windows, a Linux binary from WSL/Linux; say which one you built rather than implying the other.
- Check whether the change makes README.md or CLAUDE.md drift:
  - New script / removed dependency / renamed module -> update README.
  - New convention or gotcha that future-you would miss -> add to CLAUDE.md (or docs/learnings.md).
  - Removed feature or file referenced in either doc -> remove the reference.
- No duplicates between README.md and CLAUDE.md. Each fact lives in exactly one place:
  - README.md = human onboarding: what the app is, install/run steps, commands, a short feature summary, repo layout sketch. No agent-facing internals.
  - CLAUDE.md = working rules for an agent editing this repo: conventions, gotchas, architecture internals, "how to add a feature", invariants.
  - If a fact would fit both, put it in CLAUDE.md and link from README only if a human reader needs the pointer.
- If neither doc needs to change, say so explicitly in the pre-commit summary so it's a deliberate decision, not an oversight.

## TDD

Write code red-green-refactor:

1. Red - add a failing test that pins the behaviour you want. Run the relevant suite and confirm it fails for the right reason (not a typo, not a missing import).
2. Green - write the smallest production change that makes it pass. No speculative branches, no helper extraction yet.
3. Refactor - once green, clean up names, extract duplication, tighten types. Tests stay green throughout.

Two test layers, pick the one that owns the behaviour:
- Frontend (React/TS) -> `npm test` (Vitest).
- Rust backend / Tauri commands -> `cargo test` in `src-tauri/`.

Don't skip red. A test that's never seen failing is a test you can't trust. Don't refactor on red - get to green first, then improve.
