import { cn } from "@superset/ui/utils";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	FLEET_ICON_SLOT_CLASS,
	fleetProjectRowClass,
} from "../../utils/sidebarLayout";
import { FleetCleanProjectIcon } from "../FleetCleanProjectIcon";

/** The project under the pointer while By project is reordered: its header with no counts. */
export function FleetDraggedProject({
	project,
}: {
	project: DashboardSidebarProject;
}) {
	return (
		// dnd-kit measures this element, and the row's own margin would move a keyboard drag off the list's column.
		<div data-fleet-dragged-project={project.id}>
			<div
				className={cn(
					"mx-2 flex items-center gap-1 rounded-md pr-1 pl-2",
					fleetProjectRowClass(null, false),
					"bg-fill-selected backdrop-blur-md",
				)}
			>
				<div
					className={cn(
						"flex shrink-0 items-center justify-center",
						FLEET_ICON_SLOT_CLASS,
					)}
				>
					<FleetCleanProjectIcon project={project} />
				</div>
				<span className="min-w-0 truncate">{project.name}</span>
			</div>
		</div>
	);
}
