import type { Meta, StoryObj } from "@storybook/react-vite";
import { cn } from "@superset/ui/utils";
import { expect, fn, userEvent, within } from "storybook/test";
import { FleetPageChoices } from "../FleetPageChoices";
import { FleetPageView } from "./FleetPageView";

const meta = {
	component: FleetPageView,
	args: {
		phase: "ready",
		isBusy: false,
		oldRevision: null,
		onShowNewest: fn(),
		onRetry: fn(),
		children: (
			<div className="size-full bg-card p-6 text-sm">
				Invented sidebar: how it looks now
			</div>
		),
	},
	decorators: [
		(Story, { parameters }) => (
			<div className={cn("h-96 w-[420px] border", parameters.frame)}>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof FleetPageView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Newest: Story = {};

export const Loading: Story = { args: { phase: "loading", isBusy: true } };

export const Copying: Story = {
	args: { phase: "loading", wait: "copying" },
};

export const CannotReachTheOtherMac: Story = {
	args: { phase: "loading", wait: "unreachable" },
};

export const DiskFull: Story = {
	args: { phase: "loading", wait: "full" },
};

export const NotSentYet: Story = {
	args: { phase: "loading", wait: "unsent" },
};

export const NewerVersionCannotCome: Story = {
	args: { wait: "unreachable" },
};

export const NewerVersionCannotComeUnderSend: Story = {
	args: {
		wait: "unreachable",
		over: (
			<FleetPageChoices
				changes={["Build", "Later", "Keep the old header"].map((pick, n) => ({
					key: `${n + 1} Idea`,
					json: JSON.stringify(pick),
				}))}
				tones={{ Build: "ok", Later: "call" }}
				isWaiting
				unsent={0}
				isSending={false}
				isPressed={false}
				outcome={null}
				error={null}
				onSend={fn()}
			/>
		),
	},
	parameters: { frame: "h-96 w-[260px]" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByText(/Later/));
		const notice = canvas.getByText(/can't reach/).getBoundingClientRect();
		const send = canvas.getByRole("button", { name: "Send to session" });
		await expect(send.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			notice.top,
		);
	},
};

const isCut = (element: Element) =>
	element.scrollWidth > element.clientWidth ||
	element.scrollHeight > element.clientHeight;

const NARROW = { frame: "h-60 w-[180px]" };

export const NarrowCannotReach: Story = {
	args: { phase: "loading", wait: "unreachable" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/can't reach/))).toBe(
			false,
		);
	},
};

export const NarrowNewerVersionCannotCome: Story = {
	args: { wait: "unreachable" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/can't reach/))).toBe(
			false,
		);
	},
};

export const NarrowDiskFull: Story = {
	args: { phase: "loading", wait: "full" },
	parameters: NARROW,
	play: async ({ canvasElement }) => {
		await expect(isCut(within(canvasElement).getByText(/too full/))).toBe(
			false,
		);
	},
};

export const Wide: Story = {
	args: { phase: "loading", wait: "unsent" },
	parameters: { frame: "w-[900px]" },
};

export const NotOnThisMac: Story = {
	args: { phase: "missing" },
	play: async ({ canvasElement, args }) => {
		await userEvent.tab();
		await userEvent.keyboard("{Enter}");
		await expect(args.onRetry).toHaveBeenCalledOnce();
		await expect(canvasElement).toContainElement(
			document.activeElement as HTMLElement,
		);
	},
};

export const CouldNotOpen: Story = { args: { phase: "failed" } };

export const TurnedOff: Story = { args: { phase: "off" } };

export const OlderVersion: Story = {
	args: { oldRevision: 1 },
	play: async ({ canvasElement, args }) => {
		const back = within(canvasElement).getByRole("button", {
			name: "Back to current",
		});
		await userEvent.click(back);
		await expect(args.onShowNewest).toHaveBeenCalledOnce();
	},
};
