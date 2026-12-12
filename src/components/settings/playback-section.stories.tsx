import type { Meta, StoryObj } from "@storybook/react-vite";
import { PlaybackSection } from "@/components/settings/playback-section";
import { frame } from "@/test/stories";

const meta = {
  title: "Settings/PlaybackSection",
  component: PlaybackSection,
  tags: ["autodocs"],
  decorators: [frame("w-[640px] bg-background p-4 text-foreground")],
} satisfies Meta<typeof PlaybackSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RevealOnHoverOn: Story = {
  parameters: { settings: { revealTransportOnHover: true } },
};

export const RevealOnHoverOff: Story = {
  parameters: { settings: { revealTransportOnHover: false } },
};
