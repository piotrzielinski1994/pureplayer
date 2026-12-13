#!/usr/bin/env bash
# Release prebuild hook (pureui tauri-release.yml): fetch the native runtime the bundle ships per OS.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$1" in
  macOS) scripts/fetch-libmpv.sh macos ;;
  Windows) scripts/fetch-libmpv.sh windows ;;
  Linux) scripts/fetch-ffmpeg.sh x86_64-unknown-linux-gnu ;;
  *) echo "unknown runner.os: $1" >&2; exit 1 ;;
esac
