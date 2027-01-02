import type { Meta, StoryObj } from "@storybook/react-vite";
import { LuMonitorOff } from "react-icons/lu";
import { expect, fn, userEvent, within } from "storybook/test";
import type { RecoveryNotice } from "../../utils/recoveryNotice";
import { FleetRecoverPill } from "./FleetRecoverPill";

const PANE_WIDTHS = [
	["wide", "w-[900px]"],
	["normal", "w-[640px]"],
	["narrowest", "w-[277px]"],
] as const;

const OFFER_DETAIL =
	"Another Mac continues it from the last copy, in about 6 minutes.";
const partly: RecoveryNotice = {
	kind: "offer",
	note: "The last 12 minutes are missing.",
	detail: OFFER_DETAIL,
	isPartly: true,
};

/** Each state in a wide, a normal and the narrowest pane. */
const meta = {
	component: FleetRecoverPill,
	args: {
		label: "Studio32 is offline",
		detail:
			"It may be asleep, without internet, or not running Paradev. This connects by itself once it's back.",
		hostName: null,
		downSince: null,
		note: "for 14m · screen from 18h ago",
		offlineMark: <LuMonitorOff aria-hidden="true" className="size-4" />,
		dialing: true,
		onRetry: fn<() => void>(),
		onContinue: fn<() => void>(),
		onOpen: fn<(workspaceId: string) => void>(),
		recovery: null,
	},
	render: (args) => (
		<div className="flex flex-col gap-4">
			{PANE_WIDTHS.map(([name, width]) => (
				<div
					key={name}
					data-testid={name}
					className={`relative h-44 overflow-hidden border bg-background text-sm ${width}`}
				>
					{Array.from({ length: 8 }, (_, line) => `line-${line}`).map(
						(line) => (
							<div key={line} className="truncate font-mono">
								$ bun test packages/garden --only-failures --bail
							</div>
						),
					)}
					<FleetRecoverPill {...args} />
				</div>
			))}
		</div>
	),
	play: async ({ canvasElement }) => {
		for (const pane of canvasElement.querySelectorAll("[data-testid]")) {
			const box = pane.getBoundingClientRect();
			for (const part of pane.querySelectorAll("[aria-live] > *")) {
				// The spinner's dots move inside a box of their own.
				if (part.matches(".sr-only") || !part.textContent) continue;
				const { left, right, top, bottom } = part.getBoundingClientRect();
				await expect(left).toBeGreaterThanOrEqual(box.left);
				await expect(right).toBeLessThanOrEqual(box.right);
				await expect(top).toBeGreaterThanOrEqual(box.top);
				await expect(bottom).toBeLessThanOrEqual(box.bottom);
				await expect(part.scrollWidth).toBeLessThanOrEqual(part.clientWidth);
			}
		}
	},
} satisfies Meta<typeof FleetRecoverPill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Whole: Story = {
	args: {
		recovery: {
			kind: "offer",
			note: null,
			detail: OFFER_DETAIL,
			isPartly: false,
		},
	},
	play: async (context) => {
		await meta.play(context);
		const { args, canvasElement } = context;
		const pane = within(canvasElement).getByTestId("narrowest");
		const button = within(pane).getByRole("button", {
			name: "Continue on another Mac",
		});
		within(pane).getByRole("button", { name: "Retry" }).focus();
		await userEvent.tab({ shift: true });
		await expect(button).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		await expect(args.onContinue).toHaveBeenCalledOnce();
	},
};

/** Only its Paradev is gone: in rows, the title and the note keep to one line each. */
const paradevOffline = {
	label: "Paradev is offline on Studio32",
	narrow: {
		label: "Paradev is offline",
		note: "Studio32 · for 14m · screen from 18h ago",
		narrowestNote: "Studio32 · screen from 18h ago",
	},
};

const expectOneLineEach = async (
	canvasElement: HTMLElement,
	notes: { normal: string; narrowest: string },
) => {
	for (const [name, note] of Object.entries(notes)) {
		const pane = within(within(canvasElement).getByTestId(name));
		const title = pane.getByText("Paradev is offline");
		const retry = pane
			.getByRole("button", { name: "Retry" })
			.getBoundingClientRect();
		await expect(title.getClientRects()).toHaveLength(1);
		await expect(retry.top).toBeLessThan(title.getBoundingClientRect().bottom);
		const shown = pane
			.getAllByText(note)
			.filter((el) => el.getClientRects().length && !el.matches(".sr-only"));
		await expect(shown).toHaveLength(1);
		await expect(shown[0]?.getClientRects()).toHaveLength(1);
	}
};

export const ParadevOffline: Story = {
	args: { ...paradevOffline, recovery: Whole.args?.recovery },
	play: async (context) => {
		await meta.play(context);
		await expectOneLineEach(context.canvasElement, {
			normal: paradevOffline.narrow.note,
			narrowest: paradevOffline.narrow.narrowestNote,
		});
	},
};

export const Partly: Story = { args: { recovery: partly } };

/** What's missing matters more than the Mac's name, which the tooltip keeps. */
export const ParadevOfflinePartly: Story = {
	args: { ...paradevOffline, recovery: partly },
	play: async (context) => {
		await meta.play(context);
		await expectOneLineEach(context.canvasElement, {
			normal: "The last 12 minutes are missing.",
			narrowest: "The last 12 minutes are missing.",
		});
	},
};

export const NoCopy: Story = {
	args: {
		recovery: {
			kind: "cannot",
			note: "There's no copy to continue from.",
			detail: "There's no copy to continue from.",
		},
	},
	play: async (context) => {
		await meta.play(context);
		await expect(
			within(context.canvasElement).queryByRole("button", {
				name: "Continue on another Mac",
			}),
		).toBeNull();
	},
};

export const Codex: Story = {
	args: {
		recovery: {
			kind: "cannot",
			note: "Codex sessions can't continue on another Mac yet.",
			detail: "Codex sessions can't continue on another Mac yet.",
		},
	},
};

export const Continuing: Story = {
	args: { recovery: { kind: "starting", mac: "Mac64" } },
	play: async (context) => {
		await meta.play(context);
		await expect(
			within(context.canvasElement).queryByRole("button"),
		).toBeNull();
	},
};

/** Between the press and the pick of a Mac. */
export const ContinuingNoMacYet: Story = {
	args: { recovery: { kind: "starting", mac: null } },
};

export const Continued: Story = {
	args: { recovery: { kind: "live", mac: "Mac64", workspaceId: "ws-new" } },
	play: async (context) => {
		await meta.play(context);
		const { args, canvasElement } = context;
		const pane = within(canvasElement).getByTestId("narrowest");
		await userEvent.click(within(pane).getByRole("button", { name: "Open" }));
		await expect(args.onOpen).toHaveBeenCalledWith("ws-new");
	},
};

export const Failed: Story = {
	args: {
		recovery: {
			kind: "offer",
			note: "Its agent didn't start on Mac64.",
			detail: `Its agent didn't start on Mac64. ${OFFER_DETAIL}`,
			isPartly: true,
		},
	},
};

export const RefusedPartly: Story = {
	args: {
		recovery: {
			...partly,
			note: "No Mac that could take it has room now. The last 12 minutes are missing.",
		},
	},
};
