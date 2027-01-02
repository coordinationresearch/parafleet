import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useDashboardSidebarDnd } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";
import type { CleanViewProject } from "../../../../hooks/useCleanView";
import { FLEET_SECTION_GAP } from "../../../../utils/sidebarLayout";
import { FleetCleanProject } from "../FleetCleanProject";

/** A project's place in By project, which a drag of its header moves, as in All. */
export function FleetSortableCleanProject({
	listed,
	onWorkspaceHover,
}: {
	listed: CleanViewProject;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const { id } = listed.project;
	const { activeType, projectsById } = useDashboardSidebarDnd();
	const hasPlace = projectsById.has(id);
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id, disabled: !hasPlace });
	return (
		<div
			ref={setNodeRef}
			data-fleet-clean-project={id}
			className={FLEET_SECTION_GAP}
			style={{
				transform: CSS.Translate.toString(transform),
				transition,
				opacity: isDragging ? 0 : undefined,
			}}
		>
			<FleetCleanProject
				{...listed}
				onWorkspaceHover={onWorkspaceHover}
				isDraggingProject={activeType === "project"}
				dragListeners={hasPlace ? listeners : undefined}
				dragHint={hasPlace ? attributes["aria-describedby"] : undefined}
			/>
		</div>
	);
}
