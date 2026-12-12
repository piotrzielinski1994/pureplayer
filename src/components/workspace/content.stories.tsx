import type { Meta, StoryObj } from "@storybook/react-vite";
import { Content } from "@/components/workspace/content";
import {
  frame,
  OnMount,
  STORY_ACTIVE,
  STORY_LOG_LINES,
  STORY_MEDIA,
  STORY_PROGRESS,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/Content",
  component: Content,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("h-[560px] w-[960px] bg-black")],
  parameters: {
    workspace: { media: STORY_MEDIA, initialActiveMediaId: STORY_ACTIVE.id },
  },
} satisfies Meta<typeof Content>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoMedia: Story = {
  parameters: { workspace: { media: [], initialActiveMediaId: undefined } },
};

export const Loaded: Story = {};

export const ResumeOffer: Story = {
  parameters: { workspace: { initialProgress: STORY_PROGRESS } },
};

export const WithLogs: Story = {
  parameters: { workspace: { logLines: STORY_LOG_LINES } },
  render: () => (
    <OnMount run={({ toggleLogs }) => toggleLogs()}>
      <Content />
    </OnMount>
  ),
};

export const TransportHidden: Story = {
  parameters: {
    workspace: { initialTransportHidden: true },
    settings: { revealTransportOnHover: true },
  },
};
