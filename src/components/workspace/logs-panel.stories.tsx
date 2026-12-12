import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { LogsPanel } from "@/components/workspace/logs-panel";
import { frame, STORY_LOG_LINES, withWorkspace } from "@/test/stories";

const meta = {
  title: "Workspace/LogsPanel",
  component: LogsPanel,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("h-[320px] w-[960px]")],
  parameters: { workspace: { logLines: STORY_LOG_LINES } },
} satisfies Meta<typeof LogsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  parameters: { workspace: { logLines: [] } },
};

export const Populated: Story = {};

export const FilteredByLevel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      await canvas.findByRole("searchbox", { name: "Search logs" }),
      "level:error",
    );
  },
};
