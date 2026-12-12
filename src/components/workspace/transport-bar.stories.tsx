import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { TransportBar } from "@/components/workspace/transport-bar";
import {
  frame,
  OnMount,
  STORY_ACTIVE,
  STORY_DURATION_SEC,
  STORY_MEDIA,
  STORY_POSITION_SEC,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/TransportBar",
  component: TransportBar,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("w-[960px] border-t border-border")],
  parameters: {
    workspace: {
      media: STORY_MEDIA,
      initialActiveMediaId: STORY_ACTIVE.id,
      onVolumeChange: fn(),
      onMutedChange: fn(),
      onPlaybackRateChange: fn(),
    },
  },
} satisfies Meta<typeof TransportBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoMedia: Story = {
  parameters: { workspace: { media: [] } },
};

export const Playing: Story = {
  render: () => (
    <OnMount
      run={({ togglePlay, reportProgress }) => {
        togglePlay();
        reportProgress(STORY_POSITION_SEC, STORY_DURATION_SEC);
      }}
    >
      <TransportBar />
    </OnMount>
  ),
};

export const PausedMutedShuffleRepeatOne: Story = {
  parameters: { workspace: { initialMuted: true, initialVolume: 0.4 } },
  render: () => (
    <OnMount
      run={({ reportProgress, toggleShuffle, cycleRepeat }) => {
        reportProgress(STORY_POSITION_SEC, STORY_DURATION_SEC);
        toggleShuffle();
        cycleRepeat();
        cycleRepeat();
      }}
    >
      <TransportBar />
    </OnMount>
  ),
};

export const RateAndTransform: Story = {
  parameters: { workspace: { initialPlaybackRate: 1.5 } },
  render: () => (
    <OnMount
      run={({ togglePlay, reportProgress, rotateClockwise, zoomBy }) => {
        togglePlay();
        reportProgress(STORY_POSITION_SEC, STORY_DURATION_SEC);
        rotateClockwise();
        zoomBy(0.2);
      }}
    >
      <TransportBar />
    </OnMount>
  ),
};

export const Narrow: Story = {
  decorators: [frame("w-80")],
  render: () => (
    <OnMount
      run={({ reportProgress }) =>
        reportProgress(STORY_POSITION_SEC, STORY_DURATION_SEC)
      }
    >
      <TransportBar />
    </OnMount>
  ),
};
