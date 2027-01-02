import type { Meta, StoryObj } from "@storybook/react-vite";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { expect, within } from "storybook/test";
import { LONG_TEXT, SHORT_TEXT, userMessage } from "../../fixtures";
import { UserMessageRow } from "../../UserMessageRow";

/** One message the user typed at the Mac, and one the user typed on the user's phone. */
function Chat({ text, width }: { text: string; width: number }) {
	const { content, ...message } = userMessage(text);
	return (
		<div className="flex flex-col gap-2 p-3" style={{ width }}>
			<UserMessageRow harness="claude" item={userMessage(SHORT_TEXT)} />
			<UserMessageRow
				harness="claude"
				item={{
					...message,
					id: "user-2",
					content: content.map((part) => ({ ...part, sentFrom: "phone" })),
				}}
			/>
		</div>
	);
}

const meta = {
	component: Chat,
	beforeEach: () => prepareSidebarStory(),
	args: { text: SHORT_TEXT, width: 640 },
} satisfies Meta<typeof Chat>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Both bubbles have the user's color, and only the second says where it came from. */
export const Short: Story = {
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).getByText("Phone")).toBeVisible();
		expect(canvasElement.querySelectorAll("[data-fleet-bubble]")).toHaveLength(
			2,
		);
	},
};

export const LongNarrow: Story = { args: { text: LONG_TEXT, width: 380 } };
