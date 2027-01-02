import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { type ComponentPropsWithoutRef, useEffect, useRef } from "react";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { useRowStage } from "../../hooks/useRowStage";
import { skipsActiveRowScroll } from "../../utils/activeRowScroll";
import { useMacGone } from "../../utils/goneMacs";
import { useShownStage } from "../../utils/shownStageContext";
import { stripIcon } from "../../utils/stripIcon";
import { FleetMarkBadge } from "../FleetMarkBadge";
import { FleetStageIcon } from "../FleetStageIcon";

interface FleetStripIconProps extends ComponentPropsWithoutRef<"button"> {
	workspace: DashboardSidebarWorkspace;
	project?: { projectName: string | null; projectIconUrl: string | null };
	isActive: boolean;
}

/**
 * A session in the narrow sidebar: its emoji, with its stage
 * at the bottom right and its mark at the top right. Without an emoji it has its
 * project's icon. The hover card says its name.
 */
export function FleetStripIcon({
	workspace,
	project,
	isActive,
	"aria-label": busyLabel,
	...props
}: FleetStripIconProps) {
	const { t } = useLingui();
	const row = useRef<HTMLDivElement>(null);
	const shownStage = useShownStage();
	const rowStage = useRowStage(workspace);
	const isGone =
		useMacGone(workspace.hostId) && workspace.hostIsOnline === false;
	const { emoji, stage, priority, label } = stripIcon(
		workspace.name || workspace.branch,
		shownStage ?? rowStage,
	);

	useEffect(() => {
		if (!isActive) return;
		const frame = requestAnimationFrame(() => {
			if (skipsActiveRowScroll(row.current, workspace.id)) return;
			row.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
		});
		return () => cancelAnimationFrame(frame);
	}, [isActive, workspace.id]);

	return (
		<div ref={row} data-fleet-row={workspace.id} className="scroll-my-6">
			<button
				type="button"
				data-fleet-strip-icon=""
				aria-label={busyLabel ?? label}
				aria-current={isActive ? "page" : undefined}
				className={cn(
					"relative flex h-10 w-[42px] cursor-pointer items-center justify-center rounded-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
					isActive ? "bg-(--fleet-holds)" : "hover:bg-fill-hover",
				)}
				{...props}
			>
				<span
					className={cn(
						"flex items-center justify-center text-[22px] leading-none",
						isGone && "opacity-45 grayscale",
					)}
				>
					{emoji ?? (
						<ProjectThumbnail
							projectName={project?.projectName ?? t({ message: "Session" })}
							iconUrl={project?.projectIconUrl}
							className="size-[22px] text-xs"
						/>
					)}
				</span>
				<FleetStageIcon
					stage={stage}
					className="absolute -right-0.5 bottom-[3px] text-[11px] leading-none"
				/>
				{priority && (
					<span className="absolute top-px right-0">
						<FleetMarkBadge priority={priority} className="size-[13px]" />
					</span>
				)}
			</button>
		</div>
	);
}
