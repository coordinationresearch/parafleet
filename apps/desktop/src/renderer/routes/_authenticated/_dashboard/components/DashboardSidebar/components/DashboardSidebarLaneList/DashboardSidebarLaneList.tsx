import {
	SortableContext,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Fragment, type ReactNode } from "react";
import { FLEET_STRIP_GROUP_CLASS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import {
	type SidebarLaneKey,
	useSidebarLaneOrderStore,
} from "renderer/stores/sidebar-lane-order";
import { usePinnedPages } from "../../hooks/usePinnedPages";
import { laneId } from "../../hooks/useSidebarDnd";
import type { DashboardSidebarPinnedWorkspace } from "../../types";
import { DashboardSidebarPinnedSection } from "../DashboardSidebarPinnedSection";
import { SortableSidebarLane } from "../SortableSidebarLane";
import { PinnedFloatingDropZone } from "./components/PinnedFloatingDropZone";
import { useLaneDragAlignment } from "./hooks/useLaneDragAlignment";
import { usePinnedLaneLayout } from "./hooks/usePinnedLaneLayout";

interface DashboardSidebarLaneListProps {
	isCollapsed: boolean;
	isDragDisabled: boolean;
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	hasProjects: boolean;
	hasSessions: boolean;
	projectsLane: ReactNode;
	sessionsLane: ReactNode;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}

/**
 * The collapsed rail has no lane chrome, so it stacks the projects and Sessions.
 * Fleet: its sessions are over these, in Priority and Queue.
 */
export function DashboardSidebarLaneList({
	isCollapsed,
	isDragDisabled,
	pinnedWorkspaces,
	hasProjects,
	hasSessions,
	projectsLane,
	sessionsLane,
	onWorkspaceHover,
}: DashboardSidebarLaneListProps) {
	const order = useSidebarLaneOrderStore((state) => state.order);
	const { pinnedPages, setFavorite } = usePinnedPages();
	const pinnedLayout = usePinnedLaneLayout(pinnedPages.length > 0);
	const listRef = useLaneDragAlignment();
	const lanes: Record<SidebarLaneKey, ReactNode> = {
		pinned: (
			<DashboardSidebarPinnedSection
				pinnedWorkspaces={pinnedWorkspaces}
				pinnedPages={pinnedPages}
				showsPinnedPages={pinnedLayout.showsPinnedPages}
				showsDropZone={pinnedLayout.showsInlineDropZone}
				isCollapsed={isCollapsed}
				onUnpinPage={(pageId) => setFavorite(pageId, false)}
				onWorkspaceHover={onWorkspaceHover}
			/>
		),
		workspaces: projectsLane,
		sessions: sessionsLane,
	};

	if (isCollapsed) {
		const isShown: Record<SidebarLaneKey, boolean> = {
			pinned: false,
			workspaces: hasProjects,
			sessions: hasSessions,
		};
		const shown = order.filter((lane) => isShown[lane]);
		if (shown.length === 0) return null;
		return (
			<div data-fleet-strip-group="lanes" className={FLEET_STRIP_GROUP_CLASS}>
				{shown.map((lane) => (
					<Fragment key={lane}>{lanes[lane]}</Fragment>
				))}
			</div>
		);
	}

	const mountedLanes = order.filter(
		(lane) => lane !== "pinned" || pinnedLayout.isLaneMounted,
	);
	return (
		<>
			{/* Pinned pages keep the lane mounted with no pinned workspace, so
			    the first workspace pin still needs the floating target. */}
			{pinnedLayout.isFloatingDropZone && <PinnedFloatingDropZone />}
			<SortableContext
				items={mountedLanes.map(laneId)}
				strategy={verticalListSortingStrategy}
			>
				<div ref={listRef} className="mt-3 first:mt-0">
					{mountedLanes.map((lane, index) => (
						<SortableSidebarLane
							key={lane}
							lane={lane}
							isLast={index === mountedLanes.length - 1}
							isDragDisabled={isDragDisabled}
						>
							{lanes[lane]}
						</SortableSidebarLane>
					))}
				</div>
			</SortableContext>
		</>
	);
}
