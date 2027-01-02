import { cn } from "@superset/ui/utils";
import type { Priority } from "../../utils/queue";
import { FleetMarkIcon } from "../FleetMarkIcon";

/** A mark small enough for an icon's corner. */
export function FleetMarkBadge({
	priority,
	className,
}: {
	priority: Priority;
	className?: string;
}) {
	return (
		<FleetMarkIcon
			priority={priority}
			className={cn(
				"size-2.5",
				// The "!" is a hole, and black behind it keeps the icon's color from showing through.
				priority === "urgent" &&
					"bg-[radial-gradient(closest-side,#000_75%,transparent_80%)]",
				className,
			)}
		/>
	);
}
