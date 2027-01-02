import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import type { RowDot } from "../../utils/rowDot";
import { FLEET_DOT_CUT, FLEET_DOT_PLACE } from "../../utils/sidebarLayout";
import { FleetRowDot } from "../FleetRowDot";

/**
 * A row's status icon with the row's dot on its corner.
 * Only the dot takes the pointer: the archive button is under
 * the rest while the row is hovered.
 */
export function FleetDotted({
	dot,
	children,
}: {
	dot: RowDot | null;
	children: ReactNode;
}) {
	if (!dot) return children;
	return (
		<span className="pointer-events-none relative flex shrink-0 items-center">
			<span
				className={cn(
					"flex min-w-4 items-center justify-center",
					FLEET_DOT_CUT,
				)}
			>
				{children}
			</span>
			<FleetRowDot
				dot={dot}
				className={cn("pointer-events-auto", FLEET_DOT_PLACE)}
			/>
		</span>
	);
}
