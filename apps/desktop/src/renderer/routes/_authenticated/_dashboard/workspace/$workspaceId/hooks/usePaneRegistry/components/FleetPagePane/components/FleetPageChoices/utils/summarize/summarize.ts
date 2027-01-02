import type { FleetPageChange, FleetPageTone } from "shared/types/fleet-pages";

const MAX_LENGTH = 18;
const MAX_GROUPS = 4;

export interface ChoiceGroup {
	/** The answer itself. Null for what's too long to show, such as the user's notes. */
	answer: string | null;
	count: number;
	tone: FleetPageTone | null;
}

/** "Q2" of "Q2 Which look", so two questions' letters stay apart. */
const numberOf = (key: string) => /^Q\d+(?= )/.exec(key)?.[0];

const read = (json: string | null) => {
	const value: unknown = json === null ? null : JSON.parse(json);
	return ["string", "number", "boolean"].includes(typeof value)
		? String(value)
		: null;
};

/** What a Send would take, in a few words: "3 Build, 1 Later, 2 more". */
export function summarize(
	changes: FleetPageChange[],
	tones: Record<string, FleetPageTone>,
): { groups: ChoiceGroup[]; more: number } {
	const groups = new Map<string, ChoiceGroup>();
	for (const { key, json } of changes) {
		const text = read(json);
		const isShort = text !== null && text.length <= MAX_LENGTH;
		const tone = (isShort && Object.hasOwn(tones, text) && tones[text]) || null;
		const number = tone ? undefined : numberOf(key);
		const answer = isShort ? [number, text].filter(Boolean).join(" ") : null;
		const name = `${answer === null ? "long" : "short"} ${answer}`;
		const group = groups.get(name);
		if (group) group.count += 1;
		else groups.set(name, { answer, count: 1, tone });
	}
	// Answers first, what needs the user to open the list last.
	const all = [...groups.values()].sort(
		(a, b) => Number(a.answer === null) - Number(b.answer === null),
	);
	const shown = all.length > MAX_GROUPS ? all.slice(0, MAX_GROUPS - 1) : all;
	const more = all.slice(shown.length).reduce((n, { count }) => n + count, 0);
	return { groups: shown, more };
}
