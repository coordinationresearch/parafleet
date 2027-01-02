import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { stripIcon } from "../../utils/stripIcon";

/** Leads the hover card of an icon in the strip, the only place its name is. */
export function FleetStripCardHead({
	workspace,
	projectName,
}: {
	workspace: DashboardSidebarWorkspace;
	projectName: string | null;
}) {
	return (
		<div data-fleet-strip-card-head="" className="mb-2.5">
			<p className="line-clamp-2 break-words font-semibold text-sm leading-5">
				{stripIcon(workspace.name || workspace.branch, null).title}
			</p>
			{projectName && (
				<p className="truncate text-muted-foreground text-xs">{projectName}</p>
			)}
		</div>
	);
}
