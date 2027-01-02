import { Trans, useLingui } from "@lingui/react/macro";
import { workspaceTrpc } from "@superset/workspace-client";
import { ArrowUpRight } from "lucide-react";
import { type MouseEvent, useState } from "react";
import { useIsInsideChatLink } from "../../../../providers/ChatLinkProvider";
import { useChatPaneActions } from "../../../../providers/ChatPaneActionsProvider";
import { workspaceFileReference } from "../../../../utils/workspaceSource";

export function WorkspaceImage({
	workspaceId,
	source,
	alt,
	title,
	mimeType,
}: {
	workspaceId: string;
	source: string;
	alt: string;
	title: string | undefined;
	mimeType: string;
}) {
	const { t } = useLingui();
	const { openLink } = useChatPaneActions();
	const insideLink = useIsInsideChatLink();
	const image = workspaceTrpc.filesystem.readChatImage.useQuery(
		{ workspaceId, source },
		{ retry: false, refetchOnWindowFocus: false },
	);
	const [failed, setFailed] = useState(false);
	const open =
		openLink && !insideLink
			? (event: MouseEvent) =>
					openLink(workspaceFileReference(source), event, "pane")
			: undefined;
	if (image.isPending)
		return (
			<span className="block h-45 w-full max-w-md animate-pulse rounded-md bg-foreground/10" />
		);
	if (!image.data || failed)
		return (
			<span className="inline-flex max-w-full flex-wrap items-center gap-x-2 text-muted-foreground">
				{alt || <Trans>Could not load image</Trans>}
				{open && (
					<button
						type="button"
						title={source}
						className="inline-flex items-center gap-1 text-link hover:underline"
						onClick={open}
					>
						<Trans>Open in tab</Trans>
						<ArrowUpRight className="size-3.5" />
					</button>
				)}
			</span>
		);
	// Fleet: whole, and short enough that an iPhone's screenshot leaves the words around it on the screen.
	const picture = (
		<img
			className="-outline-offset-1 h-auto max-h-105 w-auto max-w-full rounded-md outline outline-foreground/15"
			alt={alt}
			title={title}
			src={`data:${mimeType};base64,${image.data}`}
			onError={() => setFailed(true)}
		/>
	);
	return (
		<span className="mr-3 inline-flex max-w-full flex-col items-start gap-1.5 align-top">
			{open ? (
				<button
					type="button"
					title={t({ message: "Open in tab" })}
					className="block max-w-full cursor-zoom-in rounded-md focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
					onClick={open}
				>
					{picture}
				</button>
			) : (
				picture
			)}
			{alt && !insideLink && (
				<span
					aria-hidden
					className="w-0 min-w-full text-muted-foreground text-xs"
				>
					{alt}
				</span>
			)}
		</span>
	);
}
