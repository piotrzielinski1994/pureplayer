import type { Meta, StoryObj } from "@storybook/react-vite";
import { Sidebar } from "@/components/workspace/sidebar";
import {
  frame,
  STORY_ACTIVE,
  STORY_MEDIA,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/Sidebar",
  component: Sidebar,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("h-[420px] w-72")],
  parameters: {
    workspace: {
      media: STORY_MEDIA,
      initialActiveMediaId: STORY_ACTIVE.id,
      initialSortKeys: ["title"],
    },
  },
} satisfies Meta<typeof Sidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  parameters: { workspace: { media: [], initialActiveMediaId: undefined } },
};

export const Populated: Story = {};

export const ByTypeDescending: Story = {
  parameters: {
    workspace: {
      initialSortKeys: ["type", "title"],
      initialSortDirection: "desc",
    },
  },
};
