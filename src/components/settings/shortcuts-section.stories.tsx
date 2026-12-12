import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShortcutsSection } from "@/components/settings/shortcuts-section";
import { frame } from "@/test/stories";

const meta = {
  title: "Settings/ShortcutsSection",
  component: ShortcutsSection,
  tags: ["autodocs"],
  decorators: [frame("w-[720px] bg-background p-4 text-foreground")],
} satisfies Meta<typeof ShortcutsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Defaults: Story = {};

export const WithOverrides: Story = {
  parameters: {
    settings: {
      shortcuts: {
        "toggle-play": ["Mod+P"],
        "toggle-mute": ["Shift+M"],
      },
    },
  },
};
