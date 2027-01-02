import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import { HiMiniPlus } from "react-icons/hi2";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import {
	FleetSectionLabel,
	SECTION_ICON,
} from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSectionLabel";
import { FleetStageCounts } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetStageCounts";
import { FleetStripProject } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetStripProject";
import { useHeaderOpenMark } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openMark";
import { fleetSectionRowClass } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import { stageCounts } from "renderer/routes/_authenticated/_dashboard/fleet/utils/stageCounts";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import {
	dropZoneId,
	SESSIONS_CONTAINER,
	useDashboardSidebarDnd,
} from "../../hooks/useSidebarDnd";
import type {
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "../../types";
import { getProjectChildrenWorkspaces } from "../../utils/projectChildren";
import { DashboardSidebarLaneBody } from "../DashboardSidebarLaneBody";
import { DashboardSidebarExpandedProjectContent } from "../DashboardSidebarProjectSection/components/DashboardSidebarExpandedProjectContent";
import { DashboardSidebarSectionHeader } from "../DashboardSidebarSectionHeader";
import { SidebarDropZone } from "../SidebarDropZone";

interface DashboardSidebarSessionsSectionProps {
	/** Every session in render order; only the collapsed rail reads it. */
	sessionWorkspaces: DashboardSidebarWorkspace[];
	/** The rows and folders the lane lists, for the header's counts. */
	sessionChildren: DashboardSidebarProjectChild[];
	isCollapsed?: boolean;
	workspaceShortcutLabels?: Map<string, string>;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
	onDeleteSection: (sectionId: string) => void;
	onRenameSection: (sectionId: string, name: string) => void;
	onToggleSectionCollapse: (sectionId: string) => void;
}

/**
 * Top-level "Sessions" lane. The
 * header (and its "+", which opens the create surface with "No project"
 * preselected) always renders in expanded mode — like the Projects header —
 * so sessions stay discoverable at zero, and toggles a persisted section
 * collapse that hides the rows. The rows are the Sessions DnD lane, rendered
 * by the same list as a project: sessions reorder, file into and out of tag
 * folders, folders drag as units, and rows cross into the Pinned section
 * (pin) and back (unpin). Fleet: the narrow strip has one button for it, as for
 * a project.
 */
export function DashboardSidebarSessionsSection({
	sessionWorkspaces,
	sessionChildren,
	isCollapsed = false,
	workspaceShortcutLabels = new Map(),
	onWorkspaceHover,
	onDeleteSection,
	onRenameSection,
	onToggleSectionCollapse,
}: DashboardSidebarSessionsSectionProps) {
	const { t } = useLingui();
	const openNewSession = useOpenNewSession();
	const { sessionItems, activeWorkspaceHome } = useDashboardSidebarDnd();
	const isSectionCollapsed = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.sessions,
	);
	const counts = useMemo(() => stageCounts(sessionChildren), [sessionChildren]);
	const openMark = useHeaderOpenMark(
		isSectionCollapsed,
		getProjectChildrenWorkspaces(sessionChildren),
	);
	// The expanded list owns its own drop zone; a collapsed section still
	// needs one so a pinned session can always land back home.
	const collapsedDropZoneEligible =
		!isCollapsed &&
		isSectionCollapsed &&
		sessionItems.length === 0 &&
		activeWorkspaceHome === SESSIONS_CONTAINER;

	const label = t({ message: "Sessions" });
	const list = {
		containerId: SESSIONS_CONTAINER,
		projectId: null,
		workspaceShortcutLabels,
		onWorkspaceHover,
		onDeleteSection,
		onRenameSection,
		onToggleSectionCollapse,
	};
	if (isCollapsed) {
		const Icon = SECTION_ICON.sessions;
		return (
			<FleetStripProject
				name={label}
				icon={
					<span className="flex size-[22px] items-center justify-center rounded-sm border border-foreground/10 bg-muted text-muted-foreground">
						<Icon className="size-3.5" />
					</span>
				}
				workspaces={sessionWorkspaces}
				{...list}
			/>
		);
	}

	return (
		<>
			<DashboardSidebarSectionHeader
				label={label}
				section="sessions"
				className={cn(
					fleetSectionRowClass(openMark !== undefined),
					"mt-(--fleet-section-gap)",
				)}
				fleetOpen={openMark}
				fleetLabel={(chevron) => (
					<FleetSectionLabel
						section="sessions"
						label={label}
						hoverIcon={chevron}
					/>
				)}
			>
				<div className="ml-1 flex size-6 shrink-0 items-center justify-center">
					<Tooltip delayDuration={500}>
						<TooltipTrigger asChild>
							<button
								type="button"
								aria-label={t({
									message: "New session",
								})}
								onClick={(event) => {
									event.stopPropagation();
									openNewSession();
								}}
								onKeyDown={(event) => event.stopPropagation()}
								className="flex size-full items-center justify-center rounded-full opacity-0 transition-[opacity,background-color] hover:bg-fill-hover focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
							>
								<HiMiniPlus className="size-4 text-muted-foreground" />
							</button>
						</TooltipTrigger>
						<TooltipContent side="bottom">
							<Trans>New session</Trans>
						</TooltipContent>
					</Tooltip>
				</div>
				{counts.total > 0 && <FleetStageCounts counts={counts} />}
			</DashboardSidebarSectionHeader>
			<DashboardSidebarLaneBody isCollapsed={isSectionCollapsed}>
				<DashboardSidebarExpandedProjectContent {...list} />
			</DashboardSidebarLaneBody>
			{collapsedDropZoneEligible && (
				<SidebarDropZone
					dropZoneId={dropZoneId(SESSIONS_CONTAINER)}
					label={t({
						message: "Drop to unpin",
					})}
				/>
			)}
		</>
	);
}
