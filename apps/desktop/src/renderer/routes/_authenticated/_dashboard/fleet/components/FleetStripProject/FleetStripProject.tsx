import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import {
	type ComponentProps,
	type ReactNode,
	useEffect,
	useState,
} from "react";
import { DashboardSidebarExpandedProjectContent } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarProjectSection/components/DashboardSidebarExpandedProjectContent";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { FLEET_GLASS_CLASS } from "../../utils/launcherSheet";
import { useOpenIdIn } from "../../utils/openMark";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { FleetSheetGlass } from "../FleetSheetGlass";

interface FleetStripProjectProps
	extends ComponentProps<typeof DashboardSidebarExpandedProjectContent> {
	name: string;
	icon: ReactNode;
	workspaces: DashboardSidebarWorkspace[];
}

/**
 * A project in the narrow sidebar: its letter, which opens its sessions beside
 * the strip, in the wide sidebar's own folders and order.
 * It is highlighted while the open session is in it and has no icon of its own.
 */
export function FleetStripProject({
	name,
	icon,
	workspaces,
	...list
}: FleetStripProjectProps) {
	const [isOpen, setIsOpen] = useState(false);
	const openId = useOpenIdIn(workspaces);
	const holdsOpen = useRowPlacesStore(
		({ copies }) =>
			openId !== undefined &&
			!copies.priority.includes(openId) &&
			!copies.queue.includes(openId),
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: opening one of its sessions closes the list
	useEffect(() => setIsOpen(false), [openId]);
	// A session's hover card lies over the list and keeps Escape to itself.
	useEffect(() => {
		if (!isOpen) return;
		const close = (event: KeyboardEvent) => {
			if (
				event.key === "Escape" &&
				document.querySelector("[data-dashboard-sidebar-hover-card]")
			)
				setIsOpen(false);
		};
		document.addEventListener("keydown", close, { capture: true });
		return () =>
			document.removeEventListener("keydown", close, { capture: true });
	}, [isOpen]);

	return (
		<Popover open={isOpen} onOpenChange={setIsOpen}>
			<Tooltip delayDuration={300}>
				<TooltipTrigger asChild>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={name}
							className={cn(
								"flex h-8 w-[42px] items-center justify-center rounded-[10px] transition-colors hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
								(isOpen || holdsOpen) &&
									"bg-(--fleet-holds) hover:bg-(--fleet-holds)",
							)}
						>
							{icon}
						</button>
					</PopoverTrigger>
				</TooltipTrigger>
				{!isOpen && <TooltipContent side="right">{name}</TooltipContent>}
			</Tooltip>
			<PopoverContent
				pointer={false}
				side="right"
				align="start"
				sideOffset={8}
				collisionPadding={8}
				aria-label={name}
				className={cn("w-72 overflow-hidden p-0", FLEET_GLASS_CLASS)}
			>
				<FleetSheetGlass />
				<div className="hide-scrollbar max-h-[min(560px,var(--radix-popover-content-available-height))] overflow-y-auto py-2">
					<div className="truncate px-4 pb-1 font-semibold text-[13px]">
						{name}
					</div>
					{workspaces.length > 0 ? (
						<DashboardSidebarExpandedProjectContent {...list} />
					) : (
						<p className="px-4 pb-1 text-[13px] text-muted-foreground">
							No sessions
						</p>
					)}
				</div>
			</PopoverContent>
		</Popover>
	);
}
