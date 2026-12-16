# pureplayer

A minimal, keyboard-driven desktop video player.

Built as a Tauri 2 desktop app with a React 19 + TypeScript frontend on the TanStack
stack (Router, Query, Hotkeys) and shadcn/ui + Tailwind v4.

## Prerequisites

- **Node.js** - version pinned in [.nvmrc](.nvmrc). Run `nvm use` before any npm command.
- **Rust** stable toolchain (`rustc`, `cargo`).
- **Tauri OS prerequisites** - platform-specific system libraries (WebKitGTK on Linux,
  Xcode CLT on macOS, WebView2 + Build Tools on Windows). See
  https://tauri.app/start/prerequisites/

If the Rust toolchain or system prerequisites are missing, `npm start` fails fast with
a build error from Cargo.

## Setup

```bash
nvm use
npm install
scripts/fetch-libmpv.sh   # Windows/macOS: download the bundled libmpv (required before any build)
scripts/fetch-ffmpeg.sh   # Linux: download the bundled ffmpeg/ffprobe sidecars (required before any build)
```

`scripts/fetch-ffmpeg.sh` downloads statically-linked `ffmpeg`+`ffprobe` for all
supported targets (macOS arm64/x64, Windows x64, Linux x64) into `src-tauri/binaries/`
(gitignored, SHA-256 pinned). `cargo` fails to build without the binary for your host
triple present. macOS binaries are GPLv3, Windows and Linux are LGPLv3 - see [docs/adr.md](docs/adr.md).
The Windows and macOS builds ship no ffmpeg: `scripts/fetch-libmpv.sh` puts the LGPL libmpv runtime into
`src-tauri/lib/` (gitignored, SHA-256 pinned) - `libmpv-2.dll` + `libmpv-wrapper.dll` on Windows (bundled by
`src-tauri/tauri.windows.conf.json`), `libmpv.dylib` + its 17 dylibs on macOS (universal, bundled into
`Contents/Frameworks` by `src-tauri/tauri.macos.conf.json`).

## Commands

| Command | Description |
| --- | --- |
| `npm start` | Run the app in development (`tauri dev`). |
| `npm run storybook` | Run Storybook for the app's components on port 6006. |
| `npm run build-storybook` | Build the static Storybook into `storybook-static/`. |
| `npm run tauri:fast` | Build the release binary (no bundle); on Linux also link the ffmpeg/ffprobe sidecars next to it. This is the only build used locally - the Desktop symlinks point at `src-tauri/target/release/pureplayer`. |

Each launch writes a fresh `pureplayer-<ts>.log` to the OS app-log dir (macOS
`~/Library/Logs/com.pzielinski.pureplayer/`).

## Installing

- **macOS (Homebrew):** `brew install --cask piotrzielinski1994/tap/pureplayer`
- **Windows (winget):** `winget install pzielinski.pureplayer`
- **Any OS (manual):** download the installer for your platform from the [latest Release](https://github.com/piotrzielinski1994/pureplayer/releases/latest).

Both package manifests are updated automatically on every published Release: the Homebrew cask via
[`publish-cask.yml`](.github/workflows/publish-cask.yml) and the winget manifest via
[`publish-winget.yml`](.github/workflows/publish-winget.yml).

## Features

- **Playlist** - flat sidebar of the open files; `Open files` (`Mod+O`) replaces it, opening from the OS (Explorer double-click) appends and plays the file, drag & drop
  appends (folders recursed, deduped, sorted) and starts playing the first dropped file. Audio files are first-class playlist items.
- **Universal playback** - every file is probed (ffprobe) and a playback strategy is chosen so the
  picture is instant and seeking is native: native-codec files play directly, others are stream-copied
  into a finished MP4, play with a background audio re-encode, or fall back to play-while-encode HLS.
  `ffmpeg`/`ffprobe` are bundled as Tauri sidecars - the app is standalone. Every file plays through a native
  mpv window when mpv starts (the strategies above are the fallback; on Windows and macOS there is no fallback, mpv is the only engine), which lists the file's audio and subtitle tracks in its OSD on load (track names only -
  switching them is not implemented).
- **Playback progress** - video files remember the position you left them at (saved every few
  seconds while playing and on pause); on open a bar above the transport offers to continue there,
  and playback starts from the beginning unless you take the offer (`Mod+Enter` resumes, `Mod+Shift+Enter` starts over). Audio always starts at 0, and a
  video played to the end is treated as finished and restarts from 0.
- **Transport** - prev/play-pause/next, seekable progress bar (click or drag), arrows seek ±5s
  (Shift ±1s), `Up`/`Down`/`M` volume + mute, `[`/`]` speed 0.5x-2x, auto-advance with repeat (`R`)
  and shuffle (`S`).
- **Viewport** - single-click play/pause, double-click / F11 / green button fullscreen
  (remembered across launches), rotate (`Mod+Shift+R`), fit modes (`F`), zoom (`=`/`-`), invert
  colors (`I`), reset (`Mod+0`). Transforms are session-sticky.
- **Command palette** (`Mod+K`) - every runnable action, each with its own global hotkey.
- **Mini player** (`Mod+Shift+M`) - hide the viewport and shrink the window to just the playlist +
  transport bar.
- **Logs panel** (`Mod+Shift+J`) - bottom-docked view of the app logs as they stream in: key=value
  runs are searchable with field filters like `level:error path:/tmp/x.mkv`; Clear in its header (`Mod+Shift+K`).
  Hidden by default, hidden on fullscreen, hidden in mini player.
- **Panel resize** (`Mod+Alt+=` / `Mod+Alt+-`) - grow or shrink the sidebar or Logs panel that holds focus or was clicked last, 5% per press.
- **Settings** (`Mod+,`) - rebind any hotkey (conflicts rejected), playback/UI defaults, theme
  (light/dark/system + per-token color customization), reveal-transport-on-hover toggle.
- **Auto-update** - see below.

Not yet: subtitles, playlist persistence.

## Releasing installers

The [`Release` workflow](.github/workflows/release.yml) builds installers for all three OSes and
publishes them to a GitHub Release. It is **manual only**: GitHub -> Actions -> "Release" -> "Run
workflow", enter a tag (e.g. `v0.1.0`). It produces a single universal macOS `.dmg`, a Windows
installer, and a Linux `.AppImage`, attached to a **draft** Release. The binaries are **unsigned**:
on macOS right-click the app and choose Open; on Windows choose "More info -> Run anyway".

To take installers down later, delete the Release (and its tag) or remove individual assets - the
download links 404 immediately. Anyone who already downloaded keeps their local copy.

### In-app auto-update

Release builds ship the Tauri v2 updater: on startup (and via **Settings -> Updates -> Check for
updates**) the app checks the latest GitHub Release's `latest.json` and, on a newer version, offers
a one-click **Update now** that downloads the signed artifact and relaunches. Update artifacts
(`.sig` files + `latest.json`) are produced by the `Release` workflow, which signs them using two
repo secrets: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (the matching
public key is baked into `src-tauri/tauri.conf.json`). **Caveat:** a build can only auto-update to
releases published *after* it - the first updater-enabled release is still a manual download, and
the pre-updater v0.1.0 cannot retro-update.

Updates are **incremental** when the previous release allows it. The `deltas` job of the `Release`
workflow (pureui `crates/pure-patchgen`) diffs each new updater artifact against the previous release's (paired by
`latest.json` platform key) and uploads one bsdiff patch per artifact plus a `deltas.json` manifest. The app then downloads just
that patch, applies it to the artifact it cached from its own last install, checks the result
against the manifest hash and the `latest.json` signature, and installs the reconstructed artifact.
Any miss - no cached artifact, no patch entry, failed hash or signature - quietly falls back to the
full download. The saving is real but not a fixed fraction: the bundle is dominated by the rarely
changing `ffmpeg`/`ffprobe` sidecars, so a patch is typically a few MB instead of ~100-200 MB. The
cache (`<app data dir>/updates`) holds exactly one artifact, the one matching the running version - so the
first update after this feature ships is still a full download, and that download seeds the cache.