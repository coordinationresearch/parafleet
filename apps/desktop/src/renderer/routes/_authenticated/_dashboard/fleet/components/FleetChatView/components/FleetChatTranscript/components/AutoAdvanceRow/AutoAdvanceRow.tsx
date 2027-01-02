import { Trans } from "@lingui/react/macro";
import { Message } from "@superset/ui/ai-elements/message";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@superset/ui/collapsible";
import { ChevronRight, FastForward } from "lucide-react";
import { DetailScroll } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/DetailScroll";
import { UserBubble } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/UserMessageRow/components/UserBubble";
import type { AutoAdvance } from "../../../../../../utils/autoAdvance";

const LABEL = "flex max-w-full items-center gap-1.5 py-1";

/** Fleet's answer in the user's place: where the user's own would be, and gray so it never reads as the user's. */
export function AutoAdvanceRow({
	id,
	advance: { answer, waited, instructions },
}: {
	id: string;
	advance: AutoAdvance;
}) {
	const label = (
		<>
			<FastForward
				aria-hidden
				className="size-3.5 shrink-0 fill-current stroke-none"
			/>
			<span className="min-w-0 truncate">
				{waited === "away" ? (
					<Trans>Fleet, while you were away</Trans>
				) : waited === null ? (
					<Trans>Fleet, without you</Trans>
				) : (
					<Trans>Fleet, after {waited} min without you</Trans>
				)}
			</span>
		</>
	);
	return (
		<Message className="pt-1.5 pb-5 pl-10" data-auto-advance="" from="user">
			{instructions ? (
				<Collapsible className="ml-auto w-full max-w-[min(100%,36rem)] font-sans text-foreground/50 text-sm">
					<CollapsibleTrigger
						className={`group/trigger -mr-1.5 ml-auto rounded px-1.5 outline-none transition-colors hover:text-foreground/80 focus-visible:bg-foreground/10 focus-visible:text-foreground/80 ${LABEL}`}
					>
						{label}
						<ChevronRight className="size-3 shrink-0 transition-transform group-data-[state=open]/trigger:rotate-90" />
					</CollapsibleTrigger>
					<CollapsibleContent className="mt-1.5 mb-1 border-border/60 border-l pl-3">
						<DetailScroll contentKey={id} focusable>
							<p className="break-words text-muted-foreground text-xs select-text">
								{instructions}
							</p>
						</DetailScroll>
					</CollapsibleContent>
				</Collapsible>
			) : (
				<span
					className={`self-end font-sans text-foreground/50 text-sm ${LABEL}`}
				>
					{label}
				</span>
			)}
			<UserBubble isFromAgent>
				<div className="break-words text-sm">{answer}</div>
			</UserBubble>
		</Message>
	);
}
