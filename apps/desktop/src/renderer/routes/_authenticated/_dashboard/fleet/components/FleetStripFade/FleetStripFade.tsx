import { cn } from "@superset/ui/utils";
import type { ComponentProps } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useFleetQuietProject } from "../../hooks/useFleetQuietProject";
import { useOpenIdIn } from "../../utils/openMark";
import { FLEET_INACTIVE } from "../../utils/projectTiers";

/** A project's letter in the narrow sidebar, faded while the wide one fades its project. */
export function FleetStripFade({
	project,
	...props
}: ComponentProps<"div"> & { project: DashboardSidebarProject }) {
	const isQuiet = useFleetQuietProject(project);
	const openId = useOpenIdIn(getProjectChildrenWorkspaces(project.children));
	const isFaded =
		openId === undefined && (isQuiet || project.groupId === FLEET_INACTIVE);
	return (
		<div
			data-fleet-quiet={isFaded || undefined}
			{...props}
			className={cn(
				"transition-opacity",
				isFaded &&
					"opacity-50 hover:opacity-100 has-[:focus-visible]:opacity-100 has-[[aria-expanded=true]]:opacity-100",
			)}
		/>
	);
}
