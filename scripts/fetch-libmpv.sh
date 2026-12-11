#!/usr/bin/env bash
# Download the libmpv runtime the app plays every file with into src-tauri/lib/.
# Files are NOT committed (src-tauri/lib/ is gitignored). Run this once locally
# and in CI before `npm start` / `npm run tauri:fast` / `npm run tauri build`.
#
#   scripts/fetch-libmpv.sh            # host platform
#   scripts/fetch-libmpv.sh windows    # libmpv-wrapper.dll + libmpv-2.dll
#   scripts/fetch-libmpv.sh macos      # libmpv.dylib + its dylibs (universal)
#
# Windows: tauri-plugin-libmpv loads libmpv-wrapper.dll + libmpv-2.dll;
# tauri.windows.conf.json bundles them as resources into <install>/lib/. Source:
# a pureplayer mirror release, because zhongfly/mpv-winbuild prunes its dated
# tags after about 30 days. libmpv-2.dll = mpv-dev-lgpl-x86_64-20261127-git-1eab28e7b5,
# libmpv-wrapper.dll = nini22P/libmpv-wrapper v0.1.1 (windows-x86_64).
#
# macOS: src-tauri/src/mpv_macos.rs loads libmpv.dylib itself (render API);
# tauri.macos.conf.json lists every dylib under bundle.macOS.frameworks, so they
# land in <exe dir>/../Frameworks (target/Frameworks for tauri:fast,
# Contents/Frameworks in the .app). Source: media-kit/libmpv-darwin-build v0.7.3
# `macos-universal-video-full` (mpv 0.36, LGPL, all ffmpeg decoders, VideoToolbox).
# The dylibs reference each other through @rpath with no usable LC_RPATH, so
# each gets an @loader_path rpath and is re-signed ad hoc (arm64 refuses to load
# a dylib whose signature the edit invalidated).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LIB_DIR="$ROOT_DIR/src-tauri/lib"

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

fetch_windows() {
  local mirror="https://github.com/piotrzielinski1994/pureplayer/releases/download/libmpv-windows-20261127"
  sha256_for() {
    case "$1" in
      libmpv-2.dll)       echo "829d3598c4aa6d0bf604e126dc14ffa963925a049ee7b019d5185aef1e0bac7c" ;;
      libmpv-wrapper.dll) echo "0d5adead5f175c55e0790a80924ec0a2636f72e3675c79a6d9d9568b2ed2384a" ;;
    esac
  }
  mkdir -p "$LIB_DIR"
  for name in libmpv-2.dll libmpv-wrapper.dll; do
    dest="$LIB_DIR/$name"
    if [ -f "$dest" ] && [ "$(sha256_of "$dest")" = "$(sha256_for "$name")" ]; then
      echo "$name: present, skipping"
      continue
    fi
    echo "$name: downloading"
    curl -fsSL "$mirror/$name" -o "$dest.part"
    got="$(sha256_of "$dest.part")"
    if [ "$got" != "$(sha256_for "$name")" ]; then
      echo "  ERROR: checksum mismatch for $name (got $got)" >&2
      rm -f "$dest.part"
      exit 1
    fi
    mv "$dest.part" "$dest"
    echo "  placed $name"
  done
}

fetch_macos() {
  local name="libmpv-libs_v0.7.3_macos-universal-video-full"
  local url="https://github.com/media-kit/libmpv-darwin-build/releases/download/v0.7.3/$name.tar.gz"
  local sha="f570695d8ba8534835dd4cba0b6e275579c1c22c01a9da0442748ca37e2daac1"
  local marker="$LIB_DIR/.$name"
  if [ -f "$marker" ] && [ -f "$LIB_DIR/libmpv.dylib" ]; then
    echo "$name: present, skipping"
    return
  fi
  local tmp
  tmp="$(mktemp -d)"
  echo "$name: downloading"
  curl -fsSL "$url" -o "$tmp/libs.tar.gz"
  got="$(sha256_of "$tmp/libs.tar.gz")"
  if [ "$got" != "$sha" ]; then
    echo "  ERROR: checksum mismatch for $name (got $got)" >&2
    rm -rf "$tmp"
    exit 1
  fi
  tar -xzf "$tmp/libs.tar.gz" -C "$tmp"
  mkdir -p "$LIB_DIR"
  for dylib in "$tmp/$name"/*.dylib; do
    install_name_tool -add_rpath @loader_path "$dylib"
    codesign --force --sign - "$dylib"
    mv "$dylib" "$LIB_DIR/"
    echo "  placed $(basename "$dylib")"
  done
  rm -rf "$tmp"
  touch "$marker"
}

platform="${1:-$(uname -s)}"
case "$platform" in
  windows|MINGW*|MSYS*|CYGWIN*) fetch_windows ;;
  macos|Darwin) fetch_macos ;;
  *)
    echo "fetch-libmpv: no bundled libmpv for '$platform' (Linux uses the ffmpeg sidecars)" >&2
    exit 1
    ;;
esac

echo "done -> $LIB_DIR"
