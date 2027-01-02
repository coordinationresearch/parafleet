import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { MachineMessageRow } from "./MachineMessageRow";

const MOVED_NOTE = `\`away\` moved this conversation from VStudio32 to Laptop at 2027-01-01 17:26 EST, because it asked to come home. Your worktree is now /Users/me/.paradev/worktrees/Memo/duo-install-now on Laptop, branch duo-install-now at 93723be3a7d3; paths and running commands from earlier turns belong to VStudio32's copy, which is archived. Background commands and timers you started there are gone; restart any you still need.

/Users/me/Desktop/Agents/away/handoffs/20270101T172629/memo-duo-install-20m-9ac44e97/HANDOFF.md lists what was uncommitted and how to bring it back. Don't move this session again.

A page stays with the workspace that published it, so the user can't see this session's earlier pages here. In your first reply, republish each page still waiting on the user from its folder and open it in this workspace's sidebar (\`superset pages list --workspace ''\` finds them).

Start your first reply with two lines: the user's task as the user asked it, and where the session stopped. Then carry on.`;

const meta = {
	component: MachineMessageRow,
	args: {
		message: {
			sender: "away",
			text: MOVED_NOTE,
			firstSentence: "`away` moved this conversation.",
			move: { from: "VStudio32", to: "Laptop" },
		},
	},
	decorators: [
		(Story) => (
			<div className="w-[760px] max-w-full p-4">
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof MachineMessageRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Moved: Story = {
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		await expect(
			drawn.getByRole("button", { name: "Moved from VStudio32 to Laptop" }),
		).toBeVisible();
		await expect(drawn.queryByText(/Then carry on/)).toBeNull();
	},
};

export const Open: Story = {
	play: async ({ canvasElement }) => {
		const drawn = within(canvasElement);
		await userEvent.click(drawn.getByRole("button"));
		await expect(await drawn.findByText(/Then carry on/)).toBeInTheDocument();
		await expect(
			drawn.getByText("superset pages list --workspace ''").tagName,
		).toBe("CODE");
	},
};

export const FromFleet: Story = {
	args: {
		message: {
			sender: "Fleet",
			text: "Claude stopped because the login expired. Continue from where you stopped.",
			firstSentence: "Claude stopped because the login expired.",
			move: null,
		},
	},
};
