import type { Decorator } from "@storybook/react-vite";
import { emit } from "@tauri-apps/api/event";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { fixtureMedia } from "@/components/workspace/__tests__/fixtures";
import type { MediaNode } from "@/components/workspace/mock-data";
import {
  useWorkspace,
  WorkspaceProvider,
} from "@/components/workspace/workspace-context";
import type { LogStream } from "@/lib/logging/log-stream";
import { demoMedia } from "@/lib/playlist/demo-seed";
import type { ProgressMap } from "@/lib/progress/progress";

export const STORY_WINDOW_LABEL = "main";

export const STORY_MEDIA: MediaNode[] = [...fixtureMedia, ...demoMedia()];
export const STORY_ACTIVE = fixtureMedia[0];
export const STORY_DURATION_SEC = 1754;
export const STORY_POSITION_SEC = 642;

export const STORY_PROGRESS: ProgressMap = {
  [STORY_ACTIVE.path]: {
    positionSec: STORY_POSITION_SEC,
    durationSec: STORY_DURATION_SEC,
    updatedAtMs: Date.UTC(2026, 11, 1),
  },
};

type StoryTrack = {
  id: number;
  type: "video" | "audio" | "sub";
  codec: string;
  lang: string;
  title: string;
  default: boolean;
  forced: boolean;
};

export const STORY_TRACKS: StoryTrack[] = [
  {
    id: 1,
    type: "video",
    codec: "h264",
    lang: "",
    title: "",
    default: true,
    forced: false,
  },
  {
    id: 1,
    type: "audio",
    codec: "aac",
    lang: "eng",
    title: "Stereo",
    default: true,
    forced: false,
  },
  {
    id: 2,
    type: "audio",
    codec: "ac3",
    lang: "jpn",
    title: "5.1 Surround",
    default: false,
    forced: false,
  },
  {
    id: 1,
    type: "sub",
    codec: "subrip",
    lang: "eng",
    title: "Full",
    default: true,
    forced: false,
  },
  {
    id: 2,
    type: "sub",
    codec: "ass",
    lang: "pol",
    title: "Signs & Songs",
    default: false,
    forced: true,
  },
];

const TRACK_PROPERTY = /^track-list\/(\d+)\/(\w+)$/;

function trackProperty(name: string): unknown {
  if (name === "track-list/count") {
    return STORY_TRACKS.length;
  }
  const match = name.match(TRACK_PROPERTY);
  if (!match) {
    return null;
  }
  const track = STORY_TRACKS[Number(match[1])];
  return track?.[match[2] as keyof StoryTrack] ?? null;
}

// The duration read is the viewport's last step after `loadfile`, so its
// property listener is attached by then: report a mid-file position first so
// the transport readout shows a plausible time instead of 00:00.
async function storyDuration(): Promise<number> {
  await emit(`mpv-event-${STORY_WINDOW_LABEL}`, {
    event: "property-change",
    name: "time-pos",
    data: STORY_POSITION_SEC,
  });
  return STORY_DURATION_SEC;
}

export function handleStoryIpc(cmd: string, payload?: unknown): unknown {
  if (cmd === "plugin:libmpv|init") {
    return STORY_WINDOW_LABEL;
  }
  if (cmd === "plugin:libmpv|get_property") {
    const { name } = payload as { name: string };
    return name === "duration" ? storyDuration() : trackProperty(name);
  }
  return null;
}

export type StoryLogLine = { raw: string; level: number };

export const STORY_LOG_LINES: StoryLogLine[] = [
  { raw: "[2026-12-01T09:00:00Z][INFO] app: frontend boot", level: 3 },
  {
    raw: "[2026-12-01T09:00:01Z][INFO] playlist: add incoming=7 new=7 total=7",
    level: 3,
  },
  {
    raw: "[2026-12-01T09:00:02Z][DEBUG] mpv: loadfile path=/media/1-opening.mp4",
    level: 2,
  },
  {
    raw: "[2026-12-01T09:00:03Z][INFO] prepare_media path=/tmp/x.mkv container=matroska v=h264 a=aac",
    level: 3,
  },
  {
    raw: "[2026-12-01T09:00:05Z][WARN] prepare_media slow path=/tmp/y.mkv",
    level: 4,
  },
  {
    raw: "[2026-12-01T09:00:07Z][ERROR] prepare_media failed: no audio or video stream path=/tmp/x.webm",
    level: 5,
  },
];

function createStoryLogStream(lines: StoryLogLine[]): LogStream {
  return {
    subscribe: (onLine) => {
      for (const line of lines) {
        onLine(line.raw, line.level);
      }
      return Promise.resolve(() => {});
    },
  };
}

export type StoryWorkspace = Omit<
  ComponentProps<typeof WorkspaceProvider>,
  "children" | "logStream"
> & { logLines?: StoryLogLine[] };

function StoryWorkspaceProvider({
  logLines = [],
  children,
  ...props
}: StoryWorkspace & { children: ReactNode }) {
  const [logStream] = useState(() => createStoryLogStream(logLines));
  return (
    <WorkspaceProvider {...props} logStream={logStream}>
      {children}
    </WorkspaceProvider>
  );
}

export const withWorkspace: Decorator = (Story, context) => (
  <StoryWorkspaceProvider
    {...((context.parameters.workspace ?? {}) as StoryWorkspace)}
  >
    <Story />
  </StoryWorkspaceProvider>
);

export function frame(className: string): Decorator {
  return (Story) => (
    <div className={className}>
      <Story />
    </div>
  );
}

type Workspace = ReturnType<typeof useWorkspace>;

export function OnMount({
  run,
  children,
}: {
  run: (workspace: Workspace) => void;
  children?: ReactNode;
}) {
  const workspace = useWorkspace();
  const hasRun = useRef(false);
  useEffect(() => {
    if (hasRun.current) {
      return;
    }
    hasRun.current = true;
    run(workspace);
  }, [run, workspace]);
  return children;
}
