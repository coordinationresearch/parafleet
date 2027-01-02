import type { TimelineEntry, TurnGroup } from "@superset/chat/core";
import type { Item, Notice, UserMessage } from "@superset/chat/protocol";
import { messageSentBy } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/utils/messageSentBy";

const COMMAND = /^\/compact(?=\s|$)/;

/** The reader gives a late line the time of the one before it, so the two are at the same moment. */
const SAME_MOMENT_MS = 5000;

export interface Compaction {
	/** The agent did it by itself, with its memory full. Undefined when its host doesn't say. */
	isAuto?: boolean;
	/** The tokens in its memory before and after. */
	from?: number;
	to?: number;
	/** The workspace of the session that asked for it. */
	sentBy?: string;
}

const isCompaction = (item: Item): item is Notice =>
	item.kind === "notice" && (item as Notice).noticeKind === "compaction";

/** What the chat knows of a compaction, or null for one that has only its words, and for any other item. */
export function compactionOf(item: Item): Compaction | null {
	return isCompaction(item)
		? ((item.compaction as Compaction | undefined) ?? null)
		: null;
}

function commandOf(entry: TimelineEntry | undefined): UserMessage | null {
	if (entry?.kind !== "item" || entry.item.kind !== "user_message") return null;
	const message = entry.item as UserMessage;
	const [part] = message.content;
	return part?.type === "text" && COMMAND.test(part.text.trim())
		? message
		: null;
}

/**
 * The turns with each `/compact` as part of what it did. Claude Code writes the
 * command after the compaction it asked for. One with words of its own stays,
 * over the compaction.
 */
export function withCompactions(groups: TurnGroup[]): TurnGroup[] {
	const shown = [...groups];
	for (let at = 0; at < shown.length; at++) {
		for (let index = 0; index < (shown[at]?.entries.length ?? 0); index++) {
			const group = shown[at] as TurnGroup;
			const entry = group.entries[index];
			if (entry?.kind !== "item" || !isCompaction(entry.item)) continue;
			if (compactionOf(entry.item)?.isAuto !== false) continue;
			const isLast = index === group.entries.length - 1;
			const from = isLast ? at + 1 : at;
			const place = isLast ? 0 : index + 1;
			const next = shown[from];
			const command = commandOf(next?.entries[place]);
			if (!next || !command) continue;
			if (command.startedAtMs - entry.item.startedAtMs > SAME_MOMENT_MS)
				continue;
			const sentBy = messageSentBy(command);
			const notice: Notice = {
				...entry.item,
				compaction: {
					...compactionOf(entry.item),
					...(sentBy && { sentBy }),
				},
			};
			const words = command.content[0];
			const hasWords =
				words?.type === "text" &&
				words.text.trim().replace(COMMAND, "").trim() !== "";
			const rest = next.entries.filter((_, other) => other !== place);
			if (from !== at) shown[from] = { ...next, entries: rest };
			shown[at] = {
				...group,
				entries: [
					...group.entries.slice(0, index),
					...(hasWords ? [{ kind: "item" as const, item: command }] : []),
					{ kind: "item", item: notice },
					...(from === at ? rest.slice(index + 1) : []),
				],
			};
			if (hasWords) index++;
			if (from !== at && rest.length === 0) shown.splice(from, 1);
		}
	}
	return shown;
}
