import { cn } from "@superset/ui/utils";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import {
	SidebarSlide,
	type SidebarSlideHold,
} from "renderer/routes/_authenticated/_dashboard/components/SidebarSlide";
import { FLEET_STRIP_HANDLE_CLASS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/flatShell";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import {
	COLLAPSED_WORKSPACE_SIDEBAR_WIDTH,
	DEFAULT_WORKSPACE_SIDEBAR_WIDTH,
	useWorkspaceSidebarStore,
} from "renderer/stores/workspace-sidebar-state";
import { WORKSPACE_SIDEBAR_ATTRIBUTE } from "./constants";
import { useAutoCollapseInNarrowWindow } from "./hooks/useAutoCollapseInNarrowWindow";
import { closeFocusedMenu } from "./utils/closeFocusedMenu";
import { getWorkspaceSidebarMaxWidth } from "./utils/getWorkspaceSidebarMaxWidth";

const subscribeToResize = (onChange: () => void) => {
	window.addEventListener("resize", onChange);
	return () => window.removeEventListener("resize", onChange);
};
const getMaxWidth = () => getWorkspaceSidebarMaxWidth(window.innerWidth);

export function WorkspaceSidebarPanel({
	className,
	/** What the panel shows while collapsed: its own icon rail, or nothing beside a separate one. */
	collapsedWidth = COLLAPSED_WORKSPACE_SIDEBAR_WIDTH,
	slides = false,
	isStrip = false,
	hold,
	children,
}: {
	className?: string;
	collapsedWidth?: number;
	slides?: boolean;
	/** Fleet: a sliding panel is its strip of icons, from `useSidebarStrip`. */
	isStrip?: boolean;
	hold?: SidebarSlideHold;
	children: ReactNode;
}) {
	const width = useWorkspaceSidebarStore((s) => s.width);
	const lastExpandedWidth = useWorkspaceSidebarStore(
		(s) => s.lastExpandedWidth,
	);
	const narrowAs = useWorkspaceSidebarStore((s) => s.narrowAs);
	const setWidth = useWorkspaceSidebarStore((s) => s.setWidth);
	const setIsResizing = useWorkspaceSidebarStore((s) => s.setIsResizing);
	useEffect(() => () => setIsResizing(false), [setIsResizing]);
	const maxWidth = useSyncExternalStore(subscribeToResize, getMaxWidth);
	useAutoCollapseInNarrowWindow();
	const isCollapsed = width === COLLAPSED_WORKSPACE_SIDEBAR_WIDTH;
	const expandedWidth = Math.min(
		isCollapsed ? lastExpandedWidth : width,
		maxWidth,
	);
	const slideWidth = isStrip
		? COLLAPSED_WORKSPACE_SIDEBAR_WIDTH
		: expandedWidth;
	const wasCollapsedRef = useRef(isCollapsed);
	useEffect(() => {
		if (wasCollapsedRef.current === isCollapsed) return;
		wasCollapsedRef.current = isCollapsed;
		if (slides) closeFocusedMenu();
	}, [slides, isCollapsed]);

	const renderPanel = (shownWidth: number) => (
		<ResizablePanel
			width={shownWidth}
			onWidthChange={(next) => setWidth(Math.min(next, maxWidth))}
			onResizingChange={setIsResizing}
			minWidth={collapsedWidth}
			maxWidth={maxWidth}
			handleSide="right"
			clampWidth={false}
			className={cn(className, isStrip && FLEET_STRIP_HANDLE_CLASS)}
			onDoubleClickHandle={() => setWidth(DEFAULT_WORKSPACE_SIDEBAR_WIDTH)}
		>
			{children}
		</ResizablePanel>
	);

	return (
		<div {...{ [WORKSPACE_SIDEBAR_ATTRIBUTE]: "" }} className="contents">
			{slides ? (
				<SidebarSlide
					mode={isCollapsed && narrowAs === "hidden" ? "closed" : "open"}
					width={slideWidth}
					edge="left"
					alwaysMounted
					hold={hold}
				>
					{() => renderPanel(slideWidth)}
				</SidebarSlide>
			) : (
				renderPanel(isCollapsed ? collapsedWidth : expandedWidth)
			)}
		</div>
	);
}
