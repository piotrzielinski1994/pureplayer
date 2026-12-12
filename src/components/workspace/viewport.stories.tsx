import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect } from "react";
import { Viewport } from "@/components/workspace/viewport";
import { useWorkspace } from "@/components/workspace/workspace-context";
import {
  frame,
  STORY_ACTIVE,
  STORY_MEDIA,
  withWorkspace,
} from "@/test/stories";

// The viewport closes both pickers whenever the mpv player (re)starts, so a
// picker opened on mount would be shut again: open it once the fake mpv has
// reported its tracks.
function OpenPickerWhenTracksLoad({ kind }: { kind: "subtitle" | "audio" }) {
  const {
    mpvSubtitleTracks,
    mpvAudioTracks,
    setSubtitlePickerOpen,
    setAudioPickerOpen,
  } = useWorkspace();
  const hasTracks =
    (kind === "subtitle" ? mpvSubtitleTracks : mpvAudioTracks).length > 0;
  useEffect(() => {
    if (!hasTracks) {
      return;
    }
    if (kind === "subtitle") {
      setSubtitlePickerOpen(true);
    } else {
      setAudioPickerOpen(true);
    }
  }, [hasTracks, kind, setSubtitlePickerOpen, setAudioPickerOpen]);
  return <Viewport />;
}

const meta = {
  title: "Workspace/Viewport",
  component: Viewport,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("h-[420px] w-[720px] bg-black")],
  parameters: {
    workspace: { media: STORY_MEDIA, initialActiveMediaId: STORY_ACTIVE.id },
    docs: {
      description: {
        component:
          "Runs against a fake mpv bridge (Tauri IPC mock): the native picture is not drawn, only the React overlays above it.",
      },
    },
  },
} satisfies Meta<typeof Viewport>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoMediaSelected: Story = {
  parameters: { workspace: { media: [], initialActiveMediaId: undefined } },
};

export const Loaded: Story = {};

export const SubtitlePicker: Story = {
  render: () => <OpenPickerWhenTracksLoad kind="subtitle" />,
};

export const AudioPicker: Story = {
  render: () => <OpenPickerWhenTracksLoad kind="audio" />,
};
