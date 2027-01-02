import { describe, expect, test } from "bun:test";
import type { TurnGroup } from "@superset/chat/core";
import type { Item, Notice } from "@superset/chat/protocol";
import { compactionOf, withCompactions } from "./compactions";

const compacted = (compaction?: object): Item => ({
	id: "compacted",
	kind: "notice",
	noticeKind: "compaction",
	startedAtMs: 2,
	text: "Conversation history was compacted",
	...(compaction && { compaction }),
});
const said = (text: string, sentBy?: string, startedAtMs = 3): Item => ({
	id: text,
	kind: "user_message",
	startedAtMs,
	content: [{ type: "text", text, ...(sentBy && { sentBy }) }],
});
const group = (turnId: string, ...items: Item[]): TurnGroup => ({
	turnId,
	turn: null,
	entries: items.map((item) => ({ kind: "item", item })),
});
const idsOf = (groups: TurnGroup[]) =>
	groups.map(({ entries }) =>
		entries.map((entry) => (entry.kind === "item" ? entry.item.id : "")),
	);
const compactionIn = (groups: TurnGroup[]) =>
	groups
		.flatMap(({ entries }) => entries)
		.map((entry) =>
			entry.kind === "item" ? compactionOf(entry.item as Notice) : null,
		)
		.find(Boolean);

describe("withCompactions", () => {
	test("takes in the command after it, with who sent it", () => {
		const shown = withCompactions([
			group("between", compacted({ isAuto: false, from: 231_000, to: 15_000 })),
			group("command", said("/compact", "night")),
			group("next", said("/build-wave build")),
		]);
		expect(idsOf(shown)).toEqual([["compacted"], ["/build-wave build"]]);
		expect(compactionIn(shown)).toEqual({
			isAuto: false,
			from: 231_000,
			to: 15_000,
			sentBy: "night",
		});
	});

	test("finds the command in the same turn, with no counts", () => {
		const shown = withCompactions([
			group(
				"turn",
				said("Hello"),
				compacted({ isAuto: false }),
				said("/compact"),
				said("Go"),
			),
		]);
		expect(idsOf(shown)).toEqual([["Hello", "compacted", "Go"]]);
		expect(compactionIn(shown)).toEqual({ isAuto: false });
	});

	test("puts a command with words of its own over it", () => {
		const shown = withCompactions([
			group("between", compacted({ isAuto: false })),
			group("command", said("/compact keep the plan")),
		]);
		expect(idsOf(shown)).toEqual([["/compact keep the plan", "compacted"]]);
	});

	test("leaves one the agent did by itself, and other commands", () => {
		const groups = [
			group("turn", compacted({ isAuto: true })),
			group("failed", said("/compact")),
			group("other", compacted({ isAuto: false }), said("/compaction")),
			group("unknown", compacted(), said("/compact")),
			group(
				"later",
				compacted({ isAuto: false }),
				said("/compact", "night", 3_600_000),
			),
		];
		expect(withCompactions(groups)).toEqual(groups);
	});
});
