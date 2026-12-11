// Windows and macOS ship libmpv and no ffmpeg/ffprobe sidecars, so there an mpv
// failure has nowhere to fall back to. Only Linux keeps the ffmpeg path.
export function hasFfmpegFallbackFor(userAgent: string): boolean {
  return !userAgent.includes("Windows") && !isMacOSFor(userAgent);
}

export function hasFfmpegFallback(): boolean {
  return hasFfmpegFallbackFor(navigator.userAgent);
}

export function isMacOSFor(userAgent: string): boolean {
  return userAgent.includes("Macintosh");
}

// macOS has no mpv window embedding (`--wid`), so mpv runs through the app's
// own render-API backend (`src-tauri/src/mpv_macos.rs`) instead of the plugin.
export function isMacOS(): boolean {
  return typeof navigator !== "undefined" && isMacOSFor(navigator.userAgent);
}
