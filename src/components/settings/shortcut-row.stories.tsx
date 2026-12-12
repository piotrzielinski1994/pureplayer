import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShortcutRow } from "@/components/settings/shortcut-row";
import { SHORTCUT_ACTIONS } from "@/lib/shortcuts/registry";
import { resolveShortcuts } from "@/lib/shortcuts/resolve";
import { frame } from "@/test/stories";

const togglePlay = SHORTCUT_ACTIONS.find(
  (action) => action.id === "toggle-play",
)!;
const defaults = resolveShortcuts({});
const overridden = resolveShortcuts({ "toggle-play": ["Mod+P"] });

const meta = {
  title: "Settings/ShortcutRow",
  component: ShortcutRow,
  tags: ["autodocs"],
  decorators: [frame("w-[640px] bg-background px-4 text-foreground")],
  args: {
    action: togglePlay,
    binding: defaults["toggle-play"][0],
    effective: defaults,
    hasOverride: false,
  },
} satisfies Meta<typeof ShortcutRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Overridden: Story = {
  args: {
    binding: "Mod+P",
    effective: overridden,
    hasOverride: true,
  },
  parameters: { settings: { shortcuts: { "toggle-play": ["Mod+P"] } } },
};
