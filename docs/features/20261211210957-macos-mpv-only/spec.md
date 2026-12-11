# 20261211210957-macos-mpv-only | macOS plays only through bundled libmpv

## Overview

The macOS build still plays through the ffmpeg sidecars + `<video>`: tauri-plugin-libmpv
cannot embed mpv on macOS (mpv supports `--wid` only on win32, X11 and Android), and no
libmpv is bundled. This feature makes macOS play every file through a bundled libmpv,
drawn inside the app window, and drops ffmpeg/ffprobe from the macOS build - the same end
state as `20261127191306-windows-mpv-only` on Windows.

## Acceptance Criteria

- AC-001: The macOS build (`tauri:fast` and the `.app`) contains no `ffmpeg`/`ffprobe` and
  contains `libmpv.dylib` and its dylibs in `<exe dir>/../Frameworks`.
- AC-002: Every format in `bundle.fileAssociations` plays in the viewport through mpv, with
  the UI (sidebar, transport, overlays, logs) drawn over the picture.
- AC-003: Seek, pause, volume, mute, speed, audio/subtitle track pickers, rotate, fit, zoom,
  invert and the OSD status texts work on macOS as on Windows.
- AC-004: When mpv fails to start or to load a file on macOS, the viewport shows the
  "Could not play this file" state; no `prepare_media` call, no sidecar spawn.
- AC-005: `scripts/fetch-libmpv.sh macos` fetches the libmpv runtime (pinned URL + SHA-256);
  the `Release` workflow runs it on the macOS runner.

## User Test Cases

- TC-001: `scripts/fetch-libmpv.sh`, `npm run tauri:fast`, launch the binary -> drop an MKV
  (HEVC + Opus), an MP4, a WebM (VP9), an AVI and an MP3 -> each plays; the log shows
  `mpv: libmpv loaded` and `mpv: video layer attached under the webview`.
- TC-002: Resize the window, toggle the sidebar and logs panel, go fullscreen -> the picture
  stays inside the viewport box and stays sharp.
- TC-003: Rotate, zoom, fit modes, invert, switch audio/subtitle track -> picture and OSD follow.

## Data Model

No change.

## Edge Cases

- Audio-only file after a video: `force-window` keeps the layer black instead of the last frame.
- Window moved to a display with a different scale: the layer keeps the scale it got at
  start (blurry or oversized picture) until the next launch.
- Missing dylibs: the build fails in tauri-build ("Library not found"), so a broken app cannot ship.

## Dependencies

- media-kit/libmpv-darwin-build v0.7.3 `libmpv-libs_v0.7.3_macos-universal-video-full.tar.gz`.
- `libloading` 0.8, `objc2` 0.6 (macOS only).
