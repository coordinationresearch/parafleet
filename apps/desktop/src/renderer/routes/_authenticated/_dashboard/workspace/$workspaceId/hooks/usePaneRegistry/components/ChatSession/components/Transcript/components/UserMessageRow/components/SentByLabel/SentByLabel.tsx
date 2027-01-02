import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { FleetSessionLink } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSessionLink";
import { FleetSessionLinkLabel } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSessionLinkLabel";
import { FleetSessionProjectIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetSessionProjectIcon";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";

const LABEL =
	"mr-0.5 flex max-w-full items-center gap-1.5 self-end font-medium font-sans text-muted-foreground text-xs";
const BOT = <Bot aria-hidden className="size-[15px] shrink-0" />;

/** The session whose agent sent the message under it, as the Driver's label is shown. A press opens that session. */
export function SentByLabel({ workspaceId }: { workspaceId: string }) {
	const navigate = useNavigate();
	const isKnown = useHostWorkspacesSelector(({ findWorkspace }) =>
		Boolean(findWorkspace(workspaceId)),
	);
	if (!isKnown) {
		return (
			<span className={LABEL}>
				{BOT}
				<Trans>Another agent</Trans>
			</span>
		);
	}
	return (
		<FleetSessionLink workspaceId={workspaceId}>
			<button
				className={`${LABEL} rounded transition-colors hover:text-foreground`}
				data-sent-by={workspaceId}
				onClick={() => void navigateToWorkspace(workspaceId, navigate)}
				type="button"
			>
				<FleetSessionProjectIcon
					className="size-[15px] shrink-0"
					fallback={BOT}
					workspaceId={workspaceId}
				/>
				<span className="min-w-0 truncate">
					<FleetSessionLinkLabel workspaceId={workspaceId} />
				</span>
			</button>
		</FleetSessionLink>
	);
}
