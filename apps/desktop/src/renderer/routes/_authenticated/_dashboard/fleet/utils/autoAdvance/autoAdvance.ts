import type { Item, Notice } from "@superset/chat/protocol";

/** How a host's notice of an answer Fleet gave begins (`fleetNotice` in the host service). */
const OPENING = "Auto-advanced by Fleet: ";
/** Only the openings of Fleet's own three go-aheads (chap/tick.py), so "don't go with your recommendation" shows as it is. */
const GO_AHEAD =
	/^(?:the user's away until .{1,40}?\. |the user .{1,60}? (?:in|within) (\d{1,3}) minutes, so )go with your recommendation\b/i;

export interface AutoAdvance {
	/** What Fleet answered in the user's place. */
	answer: string;
	/** How many minutes it waited for the user, or "away" when the user was out. Null when it doesn't say. */
	waited: number | "away" | null;
	/** All of what the agent was told, when `answer` is only part of it. */
	instructions: string | null;
}

/** An answer Fleet gave for the user, or null for any other notice. The phone has the same rule (`AutoAdvance` in FleetPhoneKit). */
export function autoAdvance(item: Item): AutoAdvance | null {
	if (item.kind !== "notice") return null;
	const { text } = item as Notice;
	if (!text?.startsWith(OPENING)) return null;
	const told = text.slice(OPENING.length).trim();
	if (!told) return null;
	const goAhead = GO_AHEAD.exec(told);
	if (!goAhead) return { answer: told, waited: null, instructions: null };
	return {
		answer: "Go with your recommendation",
		waited: goAhead[1] ? Number(goAhead[1]) : "away",
		instructions: told.charAt(0).toUpperCase() + told.slice(1),
	};
}
