import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import {
	getStatusTooltip,
	StatusIndicator,
} from "renderer/screens/main/components/StatusIndicator";
import type { RowDot } from "../../utils/rowDot";

/**
 * A row's dot: red when its agent stopped on an error, blue until the user opens its
 * last reply, green for its first minute. It stays while
 * the row is hovered, and says what it means. At 70%
 *.
 */
export function FleetRowDot({
	dot,
	className,
}: {
	dot: RowDot;
	className?: string;
}) {
	const label =
		dot === "failed"
			? getStatusTooltip("failed")
			: dot === "unread"
				? "Unread"
				: "New session";
	return (
		<Tooltip delayDuration={150} disableHoverableContent>
			<TooltipTrigger asChild>
				<span
					role="img"
					data-fleet-dot={dot}
					aria-label={label}
					className={cn(
						"flex size-2 shrink-0 items-center justify-center opacity-70",
						className,
					)}
				>
					{dot === "failed" ? (
						<StatusIndicator status="failed" />
					) : (
						<span
							className={cn(
								"size-1.5 rounded-full",
								dot === "unread" ? "bg-blue-500" : "bg-green-500",
							)}
						/>
					)}
				</span>
			</TooltipTrigger>
			<TooltipContent side="top">{label}</TooltipContent>
		</Tooltip>
	);
}
