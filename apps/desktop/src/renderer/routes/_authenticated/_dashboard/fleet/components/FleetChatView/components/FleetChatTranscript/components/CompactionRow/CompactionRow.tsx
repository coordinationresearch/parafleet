import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { useNavigate } from "@tanstack/react-router";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { Compaction } from "../../../../../../utils/compactions";
import { readName } from "../../../../../../utils/queue";
import { FleetSessionLink } from "../../../../../FleetSessionLink";
import { FleetSessionProjectIcon } from "../../../../../FleetSessionProjectIcon";

const LINE = <span aria-hidden className="h-px min-w-2 flex-1 bg-border" />;

/** Where the agent's memory of the chat was cut down to a summary: a line across the chat, with who asked for it. */
export function CompactionRow({
	compaction: { isAuto, from, to, sentBy },
}: {
	compaction: Compaction;
}) {
	const navigate = useNavigate();
	const { formatCompactNumber } = useFormat();
	const name = useHostWorkspacesSelector(({ findWorkspace }) => {
		const session = sentBy ? findWorkspace(sentBy) : undefined;
		return session ? readName(session.name).title : null;
	});
	const sender = sentBy && name && (
		<FleetSessionLink workspaceId={sentBy}>
			<button
				type="button"
				className="inline-flex min-w-0 cursor-pointer items-center gap-1 rounded-sm font-medium outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
				onClick={() => void navigateToWorkspace(sentBy, navigate)}
			>
				<FleetSessionProjectIcon
					workspaceId={sentBy}
					className="size-3.5 shrink-0"
				/>
				<span className="min-w-0 truncate">{name}</span>
			</button>
		</FleetSessionLink>
	);
	const before = from && formatCompactNumber(from);
	const after = to && formatCompactNumber(to);
	return (
		<div
			className="flex items-center gap-2 py-1 font-sans text-muted-foreground text-xs"
			data-compaction=""
		>
			{LINE}
			<span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
				{sender ? (
					<Trans>Compacted by {sender}</Trans>
				) : sentBy ? (
					<Trans>Compacted by another agent</Trans>
				) : isAuto ? (
					<Trans>Compacted automatically</Trans>
				) : (
					<Trans>Compacted</Trans>
				)}
				{before && after && (
					<span className="shrink-0 tabular-nums">
						·{" "}
						<Trans>
							{before} → {after} tokens
						</Trans>
					</span>
				)}
			</span>
			{LINE}
		</div>
	);
}
