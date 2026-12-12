import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceLayout } from "@/components/workspace/workspace-layout";
import {
  frame,
  STORY_ACTIVE,
  STORY_MEDIA,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/WorkspaceLayout",
  component: WorkspaceLayout,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("h-[600px] w-[1100px] bg-black")],
  parameters: {
    workspace: {
      media: STORY_MEDIA,
      initialActiveMediaId: STORY_ACTIVE.id,
      initialSortKeys: ["title"],
    },
  },
} satisfies Meta<typeof WorkspaceLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyPlaylist: Story = {
  parameters: { workspace: { media: [], initialActiveMediaId: undefined } },
};

export const Default: Story = {};

export const SidebarHidden: Story = {
  parameters: { workspace: { initialSidebarHidden: true } },
};

export const MiniPlayer: Story = {
  parameters: { workspace: { initialContentHidden: true } },
};
