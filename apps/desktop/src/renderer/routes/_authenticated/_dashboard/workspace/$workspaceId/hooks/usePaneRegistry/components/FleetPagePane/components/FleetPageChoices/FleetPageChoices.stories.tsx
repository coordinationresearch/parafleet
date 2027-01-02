import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { FleetPageChoices } from "./FleetPageChoices";

const changes = [
	{ key: "layout", json: '"Two columns"' },
	{ key: "ship", json: "true" },
];

const meta = {
	component: FleetPageChoices,
	args: {
		changes,
		tones: { Build: "ok", Later: "call", "Fix it": "bad" },
		isWaiting: true,
		unsent: 0,
		isSending: false,
		isPressed: false,
		outcome: null,
		error: null,
		onSend: fn(),
	},
	decorators: [
		(Story) => (
			<div className="relative h-80 w-[420px] border">
				<div className="h-full bg-card p-6 text-sm">
					Which layout should the sidebar use?
				</div>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FleetPageChoices>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SessionWaits: Story = {
	play: async ({ canvasElement, args }) => {
		const send = within(canvasElement).getByRole("button", {
			name: "Send to session",
		});
		await waitFor(() => expect(send).toBeEnabled());
		await userEvent.click(send);
		await expect(args.onSend).toHaveBeenCalledWith(changes);
	},
};

/** A page just opened, with its picks marked. */
export const Picks: Story = {
	args: {
		changes: ["Build", "Build", "Later", "Build", "Fix it"].map((pick, n) => ({
			key: `${n + 1} Idea`,
			json: JSON.stringify(pick),
		})),
	},
};

export const Listed: Story = {
	args: Picks.args,
	play: async ({ canvasElement }) => {
		const words = within(canvasElement).getByText("Later");
		await userEvent.click(words);
		await expect(within(canvasElement).getByText("3 Idea")).toBeVisible();
	},
};

export const NobodyWaits: Story = { args: { isWaiting: false } };

/** A value changed a moment ago. */
export const JustChanged: Story = { args: { settleMs: 1_000_000 } };

export const LongAndRemoved: Story = {
	args: {
		changes: [
			{
				key: "notes",
				json: JSON.stringify(
					"Keep the header as it is, but move the search field under it. ".repeat(
						8,
					),
				),
			},
			{ key: "a-name-that-says-everything-about-its-question", json: "3" },
			{ key: "old-answer", json: null },
		],
	},
};

export const ManyValues: Story = {
	args: {
		changes: Array.from({ length: 24 }, (_, i) => ({
			key: `row-${i + 1}`,
			json: i % 3 ? "true" : '"Later"',
		})),
	},
};

/** The moment the user presses, and what it says when that takes long. */
export const Sending: Story = { args: { isSending: true } };

/** The shortcut, while the page saves what it has. */
export const Pressed: Story = { args: { isPressed: true } };

export const Sent: Story = { args: { changes: [], outcome: "sent" } };

export const Saved: Story = { args: { changes: [], outcome: "saved" } };

export const WaitsOnThisMac: Story = {
	args: { changes: [], unsent: 2, outcome: "unsent" },
};

export const SendFailed: Story = { args: { error: "send" } };

export const PageIsFull: Story = { args: { error: "quota_exceeded" } };

export const SavesTooOften: Story = { args: { error: "rate_limited" } };

export const PageMoved: Story = { args: { error: "revoked" } };

export const NotSaved: Story = {
	args: { changes: [], error: "unavailable" },
};
