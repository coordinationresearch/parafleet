import { useLingui } from "@lingui/react/macro";
import { Spinner } from "@superset/ui/spinner";
import { cn } from "@superset/ui/utils";
import { ChevronDown } from "lucide-react";
import {
	type FleetPageSession,
	isNewerLoading,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";
import { useStore } from "zustand";

/**
 * After a page's version: the arrow of its menu, which spins as a loader while a
 * newer version is on its way.
 */
export function FleetPageVersionMark({
	session,
	className,
}: {
	session: FleetPageSession;
	className: string;
}) {
	const { t } = useLingui();
	const isLoading = useStore(session.store, isNewerLoading);
	return isLoading ? (
		<Spinner
			aria-label={t({ message: "A newer version is loading" })}
			className={cn("p-px text-foreground", className)}
		/>
	) : (
		<ChevronDown className={cn("shrink-0 text-muted-foreground", className)} />
	);
}
