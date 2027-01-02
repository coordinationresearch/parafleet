import { Trans } from "@lingui/react/macro";
import { Collapsible, CollapsibleTrigger } from "@superset/ui/collapsible";
import { ArrowRightLeft, ChevronRight, MessageSquareText } from "lucide-react";
import { MarkdownView } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/MarkdownView";
import { Fold } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/Fold";
import type { MachineMessage } from "../../../../../../utils/machineMessage";

const plainCode = (text: string) => text.replaceAll("`", "");

/** Fleet: what a machine told the agent, as one quiet line that opens to all of it. */
export function MachineMessageRow({
	message: { sender, text, firstSentence, move },
}: {
	message: MachineMessage;
}) {
	const { from, to } = move ?? {};
	const Icon = move ? ArrowRightLeft : MessageSquareText;
	return (
		<Collapsible className="min-w-0 font-sans text-foreground/50 text-sm">
			<CollapsibleTrigger className="group/trigger flex max-w-full items-center gap-1.5 rounded py-1 text-left transition-colors hover:text-foreground/80">
				<Icon aria-hidden className="size-3.5 shrink-0" />
				<span className="min-w-0 truncate">
					{from ? (
						<Trans>
							Moved from {from} to {to}
						</Trans>
					) : to ? (
						<Trans>Moved to {to}</Trans>
					) : (
						`${sender}: ${plainCode(firstSentence)}`
					)}
				</span>
				<ChevronRight
					aria-hidden
					className="size-3 shrink-0 transition-transform group-data-[state=open]/trigger:rotate-90"
				/>
			</CollapsibleTrigger>
			<Fold>
				<div className="mt-1 mb-2 ml-[7px] border-border/60 border-l pl-3">
					<MarkdownView
						className="text-foreground/50 select-text"
						final
						text={text}
					/>
				</div>
			</Fold>
		</Collapsible>
	);
}
