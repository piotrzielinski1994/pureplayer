// Tauri resolves `app.shell().sidecar("ffmpeg")` to <exe_dir>/ffmpeg - the bare
// binary next to the executable. A bundle build copies the sidecars there, but
// `tauri:fast` (--no-bundle) does not, so playback fails with "bundled ffmpeg
// failed". Link the fetched per-triple sidecar into target/{release,debug}.
import { existsSync, readdirSync, symlinkSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

// Windows and macOS play through libmpv and ship no sidecars.
if (process.platform !== "linux") {
  console.log("link-sidecars: no ffmpeg sidecars on this platform, skipping");
  process.exit(0);
}

const root = resolve(import.meta.dirname, "..");
const binaries = join(root, "src-tauri", "binaries");

const triple =
  process.platform === "darwin"
    ? process.arch === "arm64"
      ? "aarch64-apple-darwin"
      : "x86_64-apple-darwin"
    : process.platform === "win32"
      ? "x86_64-pc-windows-msvc"
      : "x86_64-unknown-linux-gnu";

const ext = process.platform === "win32" ? ".exe" : "";
const available = new Set(readdirSync(binaries));

for (const profile of ["release", "debug"]) {
  const dir = join(root, "src-tauri", "target", profile);
  if (!existsSync(dir)) {
    continue;
  }
  for (const name of ["ffmpeg", "ffprobe"]) {
    const source = `${name}-${triple}${ext}`;
    if (!available.has(source)) {
      console.warn(`link-sidecars: missing binaries/${source}, skipping`);
      continue;
    }
    const target = join(dir, `${name}${ext}`);
    rmSync(target, { force: true });
    symlinkSync(join(binaries, source), target);
    console.log(`link-sidecars: ${target} -> binaries/${source}`);
  }
}