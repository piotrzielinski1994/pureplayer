import { createNoopLogStream, createPluginLogStream } from "@pziel/pureui";
import { isTauri } from "@tauri-apps/api/core";
import { attachLogger } from "@tauri-apps/plugin-log";
import { useCallback, useEffect, useState } from "react";
import { Workspace } from "@/components/workspace/workspace";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import { log } from "@/lib/logging/log";
import { demoMedia } from "@/lib/playlist/demo-seed";
import type { ProgressEntry } from "@/lib/progress/progress";
import { useProgress } from "@/lib/progress/progress-context";
import { isDevBrowser } from "@/lib/runtime/environment";
import { useSettings } from "@/lib/settings/settings-context";

// Only the real Tauri host forwards backend log records to the webview; the dev-browser + jsdom
// get the noop (attachLogger would have no plugin to talk to).
function createLogStreamForEnv() {
  return isTauri()
    ? createPluginLogStream(attachLogger)
    : createNoopLogStream();
}

// The player is rendered ONCE by the root layout and stays mounted while other
// routes paint over it: opening Settings must not unmount the <video>/mpv
// surface. mpv keeps decoding into its own native surface (audio included), so a
// teardown loses the picture for good and drops the playlist - the same
// "hide, never unmount" invariant as the mini player.
function PlayerContents({ isActive }: { isActive: boolean }) {
  const { setSubtitlePickerOpen, setAudioPickerOpen } = useWorkspace();

  // The track pickers are portaled to document.body with a huge z-index, so one
  // left open would float over the Settings page and swallow its Escape key.
  useEffect(() => {
    if (isActive) {
      return;
    }
    log.debug("navigation: player covered, track pickers closed");
    setSubtitlePickerOpen(false);
    setAudioPickerOpen(false);
  }, [isActive, setSubtitlePickerOpen, setAudioPickerOpen]);

  return <Workspace hotkeysEnabled={isActive} />;
}

export function PlayerPage({ isActive }: { isActive: boolean }) {
  const {
    settings,
    saveVolume,
    saveMuted,
    savePlaybackRate,
    saveSidebarHidden,
    saveTransportHidden,
    saveSortDirection,
  } = useSettings();
  const [logStream] = useState(createLogStreamForEnv);
  const { progress, recordProgress, forgetProgress } = useProgress();
  const handleProgressChange = useCallback(
    (path: string, entry: ProgressEntry | null) => {
      if (entry === null) {
        forgetProgress(path);
        return;
      }
      recordProgress(path, entry);
    },
    [recordProgress, forgetProgress],
  );

  return (
    <WorkspaceProvider
      media={isDevBrowser() ? demoMedia() : undefined}
      logStream={logStream}
      initialProgress={progress}
      onProgressChange={handleProgressChange}
      initialSortKeys={["title"]}
      initialSortDirection={settings.sortDirection}
      initialVolume={settings.volume}
      initialMuted={settings.isMuted}
      initialPlaybackRate={settings.playbackRate}
      initialSidebarHidden={settings.sidebarHidden}
      initialTransportHidden={settings.transportHidden}
      onVolumeChange={saveVolume}
      onMutedChange={saveMuted}
      onPlaybackRateChange={savePlaybackRate}
      onSidebarHiddenChange={saveSidebarHidden}
      onTransportHiddenChange={saveTransportHidden}
      onSortDirectionChange={saveSortDirection}
    >
      <PlayerContents isActive={isActive} />
    </WorkspaceProvider>
  );
}
