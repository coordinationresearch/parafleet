import { cn } from "@superset/ui/utils";
import {
	CircleCheck,
	CircleX,
	Info,
	type LucideIcon,
	TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import type { ExtraProps } from "streamdown";
import { type CalloutTone, calloutTone } from "../../utils/remarkCallouts";

const LOOKS: Record<
	CalloutTone,
	{ icon: LucideIcon; box: string; ink: string }
> = {
	done: {
		icon: CircleCheck,
		box: "border-emerald-500/25 bg-emerald-500/10",
		ink: "text-emerald-600 dark:text-emerald-400",
	},
	note: {
		icon: Info,
		box: "border-sky-500/25 bg-sky-500/10",
		ink: "text-sky-600 dark:text-sky-400",
	},
	risk: {
		icon: TriangleAlert,
		box: "border-amber-500/25 bg-amber-500/10",
		ink: "text-amber-600 dark:text-amber-400",
	},
	failed: {
		icon: CircleX,
		box: "border-red-500/30 bg-red-500/10",
		ink: "text-red-600 dark:text-red-400",
	},
};

/** Fleet: the one thing in a reply not to miss, in a box of its state's color. Its words say the state too. */
export function Callout({
	tone,
	children,
}: Record<string, unknown> & ExtraProps) {
	const name = calloutTone(tone);
	const { icon: Icon, box, ink } = LOOKS[name];
	return (
		<div
			className={cn(
				"mb-2 flex gap-2.5 rounded-[var(--radius-chat,0.75rem)] border px-3.5 py-2.5",
				box,
			)}
			data-callout={name}
			role="note"
		>
			<Icon aria-hidden className={cn("mt-1 size-4 shrink-0", ink)} />
			<div className="min-w-0 flex-1 [&>:last-child]:mb-0">
				{children as ReactNode}
			</div>
		</div>
	);
}
