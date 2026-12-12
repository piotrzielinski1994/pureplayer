import type { Meta, StoryObj } from "@storybook/react-vite";
import { ResumePrompt } from "@/components/workspace/resume-prompt";
import {
  frame,
  STORY_ACTIVE,
  STORY_MEDIA,
  STORY_PROGRESS,
  withWorkspace,
} from "@/test/stories";

const meta = {
  title: "Workspace/ResumePrompt",
  component: ResumePrompt,
  tags: ["autodocs"],
  decorators: [withWorkspace, frame("w-[720px]")],
  parameters: {
    workspace: {
      media: STORY_MEDIA,
      initialActiveMediaId: STORY_ACTIVE.id,
      initialProgress: STORY_PROGRESS,
    },
    docs: {
      description: {
        component:
          "Offers the saved position of the file that just started; hides itself after 10 s.",
      },
    },
  },
} satisfies Meta<typeof ResumePrompt>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Offered: Story = {};

export const NarrowTruncated: Story = {
  decorators: [frame("w-56")],
};
