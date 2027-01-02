import type { Item, Notice } from "@superset/chat/protocol";

/** How a host's notice of a message from Fleet or another agent begins (`fleetNotice` in the host service). */
const OPENING = /^Message from (?!another session\b)([^:\n]{1,60}): (?=\S)/;
const MOVED =
	/`away` moved this (?:conversation|session) (?:back )?(?:from (\S+) )?to (\S+?)(?=[.,;:]?(?:\s|$))/;
const FIRST_SENTENCE = /^[^\n]*?[.!?](?=\s|$)|^[^\n]+/;

export interface MachineMessage {
	sender: string;
	/** The whole message, as Markdown. */
	text: string;
	firstSentence: string;
	/** The Macs, when it says that the session moved. `from` is null when it names only the new one. */
	move: { from: string | null; to: string } | null;
}

/** A message that Fleet or one of the user's agents sent, or null for any other item. */
export function machineMessage(item: Item): MachineMessage | null {
	if (item.kind !== "notice") return null;
	const { noticeKind, text = "" } = item as Notice;
	if (noticeKind !== "info") return null;
	const opening = OPENING.exec(text);
	if (!opening) return null;
	const sender = opening[1];
	const body = text.slice(opening[0].length).trim();
	const moved = sender === "away" ? MOVED.exec(body) : null;
	return {
		sender,
		text: body,
		firstSentence: FIRST_SENTENCE.exec(body)?.[0] ?? body,
		move: moved && { from: moved[1] ?? null, to: moved[2] },
	};
}
