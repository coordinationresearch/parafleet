import type { DraggableSyntheticListeners } from "@dnd-kit/core";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import { cn } from "@superset/ui/utils";
import { type MouseEvent, memo, useMemo } from "react";
import { HiChevronRight } from "react-icons/hi2";
import { LuPlus } from "react-icons/lu";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useAfterMenu } from "../../../../hooks/useAfterMenu";
import type { CleanViewProject } from "../../../../hooks/useCleanView";
import { useNewInProject } from "../../../../hooks/useNewInProject";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import { filedStages } from "../../../../utils/priorityRows";
import { FLEET_INACTIVE } from "../../../../utils/projectTiers";
import {
	FLEET_ICON_SLOT_CLASS,
	fleetProjectRowClass,
} from "../../../../utils/sidebarLayout";
import {
	type HeaderStage,
	stageCountsRecord,
} from "../../../../utils/stageCounts";
import { FleetCleanProjectIcon } from "../../../FleetCleanProjectIcon";
import { FleetProjectNumber } from "../../../FleetProjectNumber";
import { FleetStageCounts } from "../../../FleetStageCounts";
import { FleetCleanRows } from "../FleetCleanRows";
import { FleetNewInProject } from "./components/FleetNewInProject";

/**
 * A project in clean mode: its name and its counts over the rows it shows. A
 * count shows or folds that stage's rows,
 * and the name closes and opens the project.
 * With no row to show it is one faint line. The "+" and a right
 * click start a session in it, and a drag, or Space and the arrows, moves it
 *.
 */
export const FleetCleanProject = memo(function FleetCleanProject({
	project,
	lists,
	counts,
	switches,
	hasRows,
	hasOwnRows,
	isOpen,
	isWhole,
	onWorkspaceHover,
	isDraggingProject,
	dragListeners,
	dragHint,
}: CleanViewProject & {
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
	/** A project is dragged: this one's rows are out of the way, still mounted. */
	isDraggingProject: boolean;
	/** Undefined for one that has no place of its own, such as Sessions. */
	dragListeners: DraggableSyntheticListeners;
	/** The id of the text that tells a screen reader how to move it. */
	dragHint: string | undefined;
}) {
	const toggleStage = useFleetSettings((state) => state.toggleCleanStage);
	const pressProject = useFleetSettings((state) => state.pressCleanProject);
	const rows = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const stageOf = useMemo(() => filedStages([project]), [project]);
	const openMark = useHeaderOpenMark(false, rows);
	const toggle = () => pressProject(project.id, hasOwnRows);
	const newHere = useNewInProject(project);
	const fromMenu = useAfterMenu(newHere.open);
	const press = (event: MouseEvent, stage: HeaderStage) => {
		event.stopPropagation();
		toggleStage(project.id, stage);
	};
	return (
		<>
			<ContextMenu>
				<ContextMenuTrigger asChild>
					{/* biome-ignore lint/a11y/useSemanticElements: it holds the counts, which are buttons of their own. */}
					<div
						role="button"
						tabIndex={0}
						aria-label={project.name}
						aria-expanded={isOpen}
						aria-roledescription={dragListeners && "sortable"}
						aria-describedby={dragHint}
						data-fleet-whole={isWhole || undefined}
						data-fleet-project={project.id}
						data-fleet-quiet={rows.length === 0 || undefined}
						data-fleet-glide=""
						data-fleet-open={openMark}
						// A right click opens the menu and leaves the keyboard where it is.
						onMouseDown={(event) => {
							if (event.button === 2) event.preventDefault();
							dragListeners?.onMouseDown?.(event);
						}}
						onTouchStart={(event) => dragListeners?.onTouchStart?.(event)}
						onClick={toggle}
						onKeyDown={(event) => {
							if (event.key !== "Enter" && event.key !== " ") return;
							// The same keys drop a held project, but not while Space that picked it up is still down.
							if (isDraggingProject) {
								if (event.repeat) {
									event.preventDefault();
									event.stopPropagation();
								}
								return;
							}
							if (event.key === " " && dragListeners && !event.repeat)
								return dragListeners.onKeyDown?.(event);
							event.preventDefault();
							if (!event.repeat) toggle();
						}}
						className={cn(
							"group mx-2 flex items-center gap-1 rounded-md pr-1 pl-2",
							// A mouse at rest would light up a project the keyboard isn't moving.
							isDraggingProject && "pointer-events-none",
							fleetProjectRowClass(
								hasRows || rows.length > 0 ? null : FLEET_INACTIVE,
								openMark !== undefined,
							),
						)}
					>
						<div
							className={cn(
								"flex shrink-0 items-center justify-center",
								FLEET_ICON_SLOT_CLASS,
							)}
						>
							<div className="group-hover:hidden">
								<FleetCleanProjectIcon project={project} />
							</div>
							<HiChevronRight
								className={cn(
									"hidden size-4 text-muted-foreground group-hover:block",
									isOpen && "rotate-90",
								)}
							/>
							<FleetProjectNumber id={project.id} />
						</div>
						<span className="min-w-8 shrink-[100000] grow truncate">
							{project.name}
						</span>
						<FleetNewInProject
							label={newHere.label}
							projectName={project.name}
							onPress={newHere.open}
						/>
						<FleetStageCounts
							data-fleet-stats={JSON.stringify(stageCountsRecord(counts))}
							counts={counts}
							onStage={press}
							switches={switches}
						/>
					</div>
				</ContextMenuTrigger>
				<ContextMenuContent onCloseAutoFocus={fromMenu.onCloseAutoFocus}>
					<ContextMenuItem onSelect={fromMenu.onSelect}>
						<LuPlus className="mr-2 size-4" />
						{newHere.label}
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>
			<div hidden={isDraggingProject}>
				{lists.map(({ id, rows, more }) => (
					<FleetCleanRows
						key={id}
						rows={rows}
						more={more}
						stageOf={stageOf}
						onWorkspaceHover={onWorkspaceHover}
					/>
				))}
			</div>
		</>
	);
});
