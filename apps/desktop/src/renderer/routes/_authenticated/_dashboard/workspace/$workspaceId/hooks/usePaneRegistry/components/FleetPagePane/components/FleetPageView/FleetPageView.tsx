import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { PageVersionBanner } from "@superset/ui/page-comments";
import { Spinner } from "@superset/ui/spinner";
import { cn } from "@superset/ui/utils";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useRef,
} from "react";
import {
	type FleetPageWait,
	isHeldUp,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";

export interface FleetPageViewProps {
	phase: "loading" | "ready" | "missing" | "failed" | "off";
	isBusy: boolean;
	/** Why a version isn't on this Mac yet. It comes by itself. */
	wait?: FleetPageWait | null;
	/** The older version the pane is held at. */
	oldRevision: number | null;
	onShowNewest: () => void;
	onRetry: () => void;
	rootRef?: RefObject<HTMLDivElement | null>;
	/** The page's frame. */
	children?: ReactNode;
	/** Over the page's frame, where no page can draw. */
	over?: ReactNode;
}

const waitText = (wait: FleetPageWait) =>
	wait === "copying" ? (
		<Trans>Copying this page to this Mac</Trans>
	) : wait === "full" ? (
		<Trans>
			This Mac's disk is too full to copy this page. It opens by itself once
			there's room
		</Trans>
	) : wait === "unreachable" ? (
		<Trans>
			This Mac can't reach the Mac that keeps your pages. It opens by itself
			once it can
		</Trans>
	) : (
		<Trans>The Mac that made this page hasn't finished sending it</Trans>
	);

export function FleetPageView({
	phase,
	isBusy,
	wait = null,
	oldRevision,
	onShowNewest,
	onRetry,
	rootRef,
	children,
	over,
}: FleetPageViewProps) {
	const ownRef = useRef<HTMLDivElement>(null);
	const root = rootRef ?? ownRef;
	// The button goes away with its message, and focus would fall to the window.
	const keepFocus = (action: () => void) => () => {
		root.current?.focus();
		action();
	};
	const startsLower = phase !== "ready" || oldRevision !== null;

	return (
		<div
			ref={root}
			tabIndex={-1}
			className={cn(
				"flex size-full min-h-0 flex-col outline-none",
				startsLower && "pt-[var(--pane-top-inset,0px)]",
			)}
		>
			{phase === "ready" && (
				<>
					{oldRevision !== null && (
						<PageVersionBanner
							version={oldRevision}
							onExit={keepFocus(onShowNewest)}
						/>
					)}
					<div
						className="relative min-h-0 flex-1 overflow-hidden"
						style={
							startsLower
								? ({ "--pane-top-inset": "0px" } as CSSProperties)
								: undefined
						}
					>
						{children}
						{over}
					</div>
					{isHeldUp(wait) && (
						<output className="shrink-0 border-t px-4 py-2 text-muted-foreground text-xs">
							{waitText(wait)}
						</output>
					)}
				</>
			)}
			{phase === "loading" && (
				<div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-muted-foreground text-sm">
					<Spinner className="size-4" />
					<output className={cn("max-w-80 text-balance", wait && "mt-3")}>
						{wait && waitText(wait)}
					</output>
				</div>
			)}
			{phase !== "ready" && phase !== "loading" && (
				<output className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground text-sm">
					{phase === "off" ? (
						<Trans>Private pages are off on this Mac</Trans>
					) : phase === "missing" ? (
						<Trans>This page isn't on this Mac yet</Trans>
					) : (
						<Trans>This page could not be opened</Trans>
					)}
					<Button
						size="xs"
						variant="outline"
						disabled={isBusy}
						onClick={keepFocus(onRetry)}
					>
						<Trans>Try again</Trans>
					</Button>
				</output>
			)}
		</div>
	);
}
