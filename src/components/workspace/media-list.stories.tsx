import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { MediaList } from "@/components/workspace/media-list";
import {
  frame,
  STORY_ACTIVE,
  STORY_MEDIA,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/MediaList",
  component: MediaList,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("flex h-[320px] w-72 flex-col bg-muted")],
  parameters: { workspace: { media: STORY_MEDIA } },
} satisfies Meta<typeof MediaList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  parameters: { workspace: { media: [] } },
};

export const OpenOrder: Story = {};

export const WithActiveItem: Story = {
  parameters: { workspace: { initialActiveMediaId: STORY_ACTIVE.id } },
};

export const SortedByTitle: Story = {
  parameters: {
    workspace: {
      initialSortKeys: ["title"],
      onSortDirectionChange: fn(),
    },
  },
};
