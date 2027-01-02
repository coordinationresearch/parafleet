import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";
import { FleetMacMark } from "../FleetMacMark";

/**
 * A row's Mac, beside its time, only when that Mac doesn't answer. The hover
 * card has its Mac and type.
 */
export function FleetRowTrouble({
	workspace,
	hasMac = false,
}: {
	workspace: Pick<
		DashboardSidebarWorkspace,
		"hostId" | "hostType" | "hostIsOnline"
	>;
	/** The row already ends in its Mac, crossed out when it doesn't answer. */
	hasMac?: boolean;
}) {
	if (hasMac || workspace.hostIsOnline !== false) return null;
	return (
		<span
			data-fleet-offline=""
			className="flex min-w-4 shrink-0 items-center justify-center empty:hidden"
		>
			<FleetMacMark {...workspace} />
		</span>
	);
}
