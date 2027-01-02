import type { Meta, StoryObj } from "@storybook/react-vite";
import { expectSoundLayout } from "renderer/lib/storybook/layoutChecks";
import { prepareSidebarStory } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/storybook/prepareSidebarStory";
import { expect, within } from "storybook/test";
import { LinkedSessionsFrame } from "../../../../../FleetLinkedSessions/storybook/LinkedSessionsFrame";
import { CompactionRow } from "./CompactionRow";

const COUNTS = { from: 230_960, to: 15_484 };

const meta = {
	component: CompactionRow,
	beforeEach: () => prepareSidebarStory(),
	args: { compaction: { isAuto: false, sentBy: "icons", ...COUNTS } },
	decorators: [
		(Story, { parameters }) => (
			<LinkedSessionsFrame links={[]}>
				<div style={{ width: parameters.paneWidth ?? 640 }} data-pane="">
					<Story />
				</div>
			</LinkedSessionsFrame>
		),
	],
} satisfies Meta<typeof CompactionRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BySession: Story = {
	play: async ({ canvasElement }) => {
		await expect(
			await within(canvasElement).findByRole("button", { name: /App icons/ }),
		).toBeVisible();
		await expect(canvasElement).toHaveTextContent("231K → 15K tokens");
	},
};

export const Typed: Story = {
	args: { compaction: { isAuto: false, ...COUNTS } },
};

export const Automatic: Story = {
	args: { compaction: { isAuto: true, ...COUNTS } },
};

/** An older host sends no counts, and the session that asked is gone. */
export const ByAClosedSession: Story = {
	args: { compaction: { isAuto: false, sentBy: "gone" } },
};

/** The name is cut, and never the counts. */
export const LongNameNarrow: Story = {
	args: { compaction: { isAuto: false, sentBy: "long", ...COUNTS } },
	parameters: { paneWidth: 340 },
	play: async ({ canvasElement }) => {
		const pane = canvasElement.querySelector<HTMLElement>("[data-pane]");
		if (!pane) throw new Error("No pane");
		expectSoundLayout(pane);
		const counts = within(pane).getByText(/231K → 15K tokens/);
		expect(counts.scrollWidth).toBeLessThanOrEqual(counts.clientWidth);
	},
};
