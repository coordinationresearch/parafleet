import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import { InlineCard, InlineCardPlaceholder } from "./InlineCard";

const toUrl = (document: string) =>
	`data:text/html;charset=utf-8,${encodeURIComponent(document)}`;

const USAGE = `<div class="stack">
<div class="grid">
<div class="card stat"><b>94.7%</b><span>Rereading the chat</span></div>
<div class="card stat"><b>4.7%</b><span>New context</span></div>
<div class="card stat blue"><b>0.6%</b><span>Everything agents write</span></div>
</div>
<div class="card">
<div class="row"><span>📱 Phone app</span><span class="pill green">Live</span></div>
<div class="row"><span>🔍 Search</span><span class="pill amber">2 seconds</span></div>
<div class="row"><span>🌐 Website</span><span class="pill red">Key expired</span></div>
</div>
</div>`;

const PROGRESS = `<div class="card stack">
<h3>Release 2.3</h3>
<div class="row"><span>Tests</span><span class="bar green"><i style="width:100%"></i></span><span class="quiet">412 of 412</span></div>
<div class="row"><span>Upload</span><span class="bar"><i style="width:62%"></i></span><span class="quiet">62%</span></div>
</div>`;

const meta = {
	title: "Chat/InlineCard",
	component: InlineCard,
	args: { html: USAGE, title: "Card", toUrl },
	decorators: [
		(Story) => (
			<div className="bg-background p-8 text-foreground text-sm">
				<div className="mx-auto max-w-2xl">
					<Story />
				</div>
			</div>
		),
	],
} satisfies Meta<typeof InlineCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As tall as its content, so no card scrolls or leaves a gap under it. */
export const NumbersAndStates: Story = {
	play: async ({ canvasElement }) => {
		const frame = await within(canvasElement).findByTitle("Card");
		await waitFor(() =>
			expect(Number.parseFloat(frame.style.height)).toBeGreaterThan(150),
		);
	},
};

export const Progress: Story = { args: { html: PROGRESS } };

export const OnItsWay: Story = { render: () => <InlineCardPlaceholder /> };
