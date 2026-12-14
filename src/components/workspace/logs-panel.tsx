import {
  LogsPanelClear,
  LogsPanelList,
  LogsPanelSearch,
  LogsPanel as SharedLogsPanel,
} from "@pziel/pureui";
import { useLogLines } from "@/components/workspace/workspace-context";

// The kv keys pureplayer's OWN backend emits (media.rs prepare_media / bg audio / remux + the
// FE log_playback bridge), so `field:value` search is useful against the local log lines.
const KV_FIELDS = [
  "path",
  "container",
  "v",
  "a",
  "plan",
  "pid",
  "out",
  "code",
  "swap_id",
  "source",
  "url",
  "root",
] as const;

export function LogsPanel() {
  const { logLines, clearLogLines } = useLogLines();

  return (
    <section
      aria-label="Logs"
      // Opaque on purpose: the window itself is transparent (the mpv surface shows
      // through the webview), so a translucent panel lets the desktop bleed in.
      className="flex h-full min-h-0 flex-col overflow-hidden bg-muted font-mono text-xs"
    >
      <SharedLogsPanel
        lines={logLines}
        kvFields={KV_FIELDS}
        onClear={clearLogLines}
      >
        <div className="flex h-7 shrink-0 items-center gap-2 border-b border-border px-2">
          <LogsPanelSearch placeholder="level:error path:/tmp/x.mkv ..." />
          <div className="ml-auto" />
          <LogsPanelClear />
        </div>
        <LogsPanelList className="min-h-0 flex-1" />
      </SharedLogsPanel>
    </section>
  );
}
