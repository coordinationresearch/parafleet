import type { Meta, StoryObj } from "@storybook/react-vite";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { LinkedSessionsFrame } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { LONG_TEXT, SHORT_TEXT, userMessage } from "../../fixtures";
import { UserMessageRow } from "../../UserMessageRow";

/** A message from `sentBy`, under one the user wrote himself. */
function Chat({
	sentBy,
	text = LONG_TEXT,
	width = 640,
}: {
	sentBy: string;
	text?: string;
	width?: number;
}) {
	const { content, ...message } = userMessage(text);
	return (
		<LinkedSessionsFrame links={[]}>
			<div className="flex flex-col gap-2 p-3" data-chat="" style={{ width }}>
				<UserMessageRow harness="claude" item={userMessage(SHORT_TEXT)} />
				<UserMessageRow
					harness="claude"
					item={{
						...message,
						id: "user-2",
						content: content.map((part) => ({ ...part, sentBy })),
					}}
				/>
			</div>
		</LinkedSessionsFrame>
	);
}

const meta = {
	component: Chat,
	beforeEach: () => prepareSidebarStory(),
	args: { sentBy: "icons" },
} satisfies Meta<typeof Chat>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Its label names the session and opens it, and only the user's own bubble has the user's color. */
export const OpenSession: Story = {
	play: async ({ canvasElement }) => {
		const label = await within(canvasElement).findByRole("button", {
			name: /App icons/,
		});
		await expect(label).toBeVisible();
		const bubbles = canvasElement.querySelectorAll("[data-bubble-fill]");
		expect(bubbles).toHaveLength(2);
		expect(canvasElement.querySelectorAll("[data-fleet-bubble]")).toHaveLength(
			1,
		);
	},
};

const LONG_NOTE = `${LONG_TEXT}\n\nWhat I saw:\n- ${SHORT_TEXT}\n- ${LONG_TEXT}\n\nNo reply needed.`;

/** Four lines show, and a press or a find in the chat shows the rest. */
export const LongNote: Story = {
	args: { text: LONG_NOTE },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const folded = () =>
			canvasElement.querySelector<HTMLElement>("[data-folded-text]");
		await waitFor(() => expect(folded()).not.toBeNull());
		const height = folded()?.clientHeight ?? 0;
		expect(height).toBeGreaterThan(70);
		expect(height).toBeLessThan(100);
		await userEvent.click(canvas.getByRole("button", { name: "Show more" }));
		await expect(canvas.getByText("No reply needed.")).toBeVisible();
		expect(folded()).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "Show less" }));
		await waitFor(() => expect(folded()).not.toBeNull());
		folded()?.dispatchEvent(new Event("beforematch"));
		await waitFor(() => expect(folded()).toBeNull());
		await userEvent.click(canvas.getByRole("button", { name: "Show less" }));
	},
};

export const LongNoteNarrow: Story = { args: { text: LONG_NOTE, width: 380 } };

export const ArchivedSession: Story = {
	args: { sentBy: "exports", text: SHORT_TEXT },
};

/** One that was deleted, or that is on a Mac this app can't see. */
export const UnknownSession: Story = {
	args: { sentBy: "gone", text: SHORT_TEXT },
	play: async ({ canvasElement }) => {
		await expect(
			within(canvasElement).getByText("Another agent"),
		).toBeVisible();
	},
};

export const LongNameNarrow: Story = {
	args: { sentBy: "long", width: 320 },
	play: async ({ canvasElement }) => {
		const chat = canvasElement.querySelector("[data-chat]");
		await waitFor(() =>
			expect(canvasElement.querySelector("[data-sent-by]")).toBeVisible(),
		);
		expect(chat?.scrollWidth).toBeLessThanOrEqual(chat?.clientWidth ?? 0);
	},
};
