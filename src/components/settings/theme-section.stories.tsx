import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeSection } from "@/components/settings/theme-section";
import { frame } from "@/test/stories";

const meta = {
  title: "Settings/ThemeSection",
  component: ThemeSection,
  tags: ["autodocs"],
  decorators: [frame("w-[720px] bg-background p-4 text-foreground")],
} satisfies Meta<typeof ThemeSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  parameters: { settings: { theme: { mode: "light" } } },
};

export const Dark: Story = {
  parameters: { settings: { theme: { mode: "dark" } } },
};

export const FollowSystem: Story = {
  parameters: { settings: { theme: { mode: "system" } } },
};

export const CustomColors: Story = {
  parameters: {
    settings: {
      theme: {
        mode: "light",
        colors: {
          light: {
            primary: "oklch(0.55 0.2 260)",
            accent: "oklch(0.95 0.03 260)",
          },
          dark: { primary: "oklch(0.7 0.15 260)" },
        },
      },
    },
  },
};
