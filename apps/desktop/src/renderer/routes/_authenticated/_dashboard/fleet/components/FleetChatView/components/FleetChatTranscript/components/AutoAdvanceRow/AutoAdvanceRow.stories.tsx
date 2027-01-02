import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { AutoAdvanceRow } from "./AutoAdvanceRow";

const TOLD =
	"The user hasn't answered in 10 minutes, so go with your recommendation and build it now. The user can still pick another option: leave the page with the options up as it is, build so the choice is easy to change, and don't ask this one again. Write it down as auto-advanced, never as the user's decision. If a step would delete data, reach other people, cost money or can't be undone, stop and ask the user first. Keep a list of every decision Fleet auto-advances in this session. When you end a turn on Done: or Review:, add a line above the last one that starts `Auto-advanced:`, names each decision and the option you built, links its page, and says the user can still pick a different one.";

const meta = {
	component: AutoAdvanceRow,
	args: {
		id: "notice-1",
		advance: {
			answer: "Go with your recommendation",
			waited: 10,
			instructions: TOLD,
		},
	},
	decorators: [
		(Story) => (
			<div className="w-[560px] max-w-full p-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof AutoAdvanceRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AfterAWait: Story = {
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		await expect(drawn.getByText("Go with your recommendation")).toBeVisible();
		await expect(drawn.queryByText(TOLD)).toBeNull();
	},
};

export const Open: Story = {
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		await userEvent.click(
			drawn.getByRole("button", { name: "Fleet, after 10 min without you" }),
		);
		await expect(await drawn.findByText(TOLD)).toBeInTheDocument();
	},
};

export const WhileAway: Story = {
	args: {
		advance: {
			answer: "Go with your recommendation",
			waited: "away",
			instructions: "The user's away until about 7 AM. Go with your recommendation.",
		},
	},
};

/** An answer with nothing more behind it has no arrow, and a long one wraps. */
export const ItsOwnWords: Story = {
	args: {
		advance: {
			answer:
				"Yes, restart the file-event service on the laptop, check the delay after a minute, and tell the other session when it's done",
			waited: null,
			instructions: null,
		},
	},
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).queryByRole("button")).toBeNull();
	},
};
