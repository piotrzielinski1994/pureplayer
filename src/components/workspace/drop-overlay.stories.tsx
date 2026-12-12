import type { Meta, StoryObj } from "@storybook/react-vite";
import { DropOverlay } from "@/components/workspace/drop-overlay";
import { frame } from "@/test/stories";

const meta = {
  title: "Workspace/DropOverlay",
  component: DropOverlay,
  tags: ["autodocs"],
  decorators: [frame("relative h-[320px] w-[560px] bg-black")],
} satisfies Meta<typeof DropOverlay>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dragging: Story = {};
