import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { SortSelector } from "@/components/workspace/sort-selector";
import { frame, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/SortSelector",
  component: SortSelector,
  tags: ["autodocs"],
  decorators: [
    withWorkspace,
    frame("flex h-9 w-72 items-center border-b bg-muted text-sm"),
  ],
  parameters: { workspace: { onSortDirectionChange: fn() } },
} satisfies Meta<typeof SortSelector>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unsorted: Story = {};

export const ByTitle: Story = {
  parameters: { workspace: { initialSortKeys: ["title"] } },
};

export const ByTypeAndTitleDescending: Story = {
  parameters: {
    workspace: {
      initialSortKeys: ["type", "title"],
      initialSortDirection: "desc",
    },
  },
};
