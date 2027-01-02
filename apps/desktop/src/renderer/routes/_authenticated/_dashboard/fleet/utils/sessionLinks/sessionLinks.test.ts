import { describe, expect, test } from "bun:test";
import type { TurnGroup } from "@superset/chat/core";
import type { Item } from "@superset/chat/protocol";
import type { FleetLink } from "shared/types/fleet-links";
import {
	linkCards,
	linkedSessions,
	markInChat,
	withCommandSenders,
	withLinkCards,
} from "./sessionLinks";

const MINUTE = 60_000;
const link = (
	from: string,
	to: string,
	kind: FleetLink["kind"],
	minute: number,
	text = "",
): FleetLink => ({ from, to, kind, at: minute * MINUTE, text });

describe("linkedSessions", () => {
	test("links both sides of a mention or a message, the newest first", () => {
		const links = [
			link("here", "a", "mention", 1),
			link("b", "here", "message", 2),
			link("a", "other", "message", 3),
		];
		expect(linkedSessions(links, "here")).toEqual(["b", "a"]);
		expect(linkedSessions(links, "a")).toEqual(["other", "here"]);
	});

	test("a look or a named session links only the side that did it", () => {
		const links = [link("here", "a", "read", 1), link("here", "b", "named", 2)];
		expect(linkedSessions(links, "here")).toEqual(["b", "a"]);
		expect(linkedSessions(links, "a")).toEqual([]);
	});

	test("one it talked with stays before those named since", () => {
		const links = [
			link("here", "a", "message", 1),
			link("here", "b", "named", 2),
			link("here", "a", "named", 3),
			link("here", "c", "named", 4),
		];
		expect(linkedSessions(links, "here")).toEqual(["a", "c", "b"]);
	});
});

describe("linkCards", () => {
	test("puts the user's mention there and the message after it on one card", () => {
		const links = [
			link("a", "here", "mention", 1, "check it"),
			link("a", "here", "read", 1),
			link("a", "here", "message", 2, "use red"),
			link("here", "a", "message", 30, "done"),
		];
		expect(
			linkCards(links, "here").map(({ sessionId, lines }) => [
				sessionId,
				lines.map(({ kind, text }) => `${kind}: ${text}`),
			]),
		).toEqual([
			["a", ["owner: check it", "in: use red"]],
			["a", ["out: done"]],
		]);
	});

	test("leaves the user's own mention here to the user's message", () => {
		expect(linkCards([link("here", "a", "mention", 1)], "here")).toEqual([]);
	});
});

describe("withLinkCards", () => {
	const item = (id: string, minute: number, kind = "agent_message"): Item => ({
		id,
		kind,
		startedAtMs: minute * MINUTE,
	});
	const group = (turnId: string, ...items: Item[]): TurnGroup => ({
		turn: null,
		turnId,
		entries: items.map((each) => ({ kind: "item", item: each })),
	});
	const ids = (groups: TurnGroup[]) =>
		groups.map(({ entries }) =>
			entries.map((entry) => (entry.kind === "item" ? entry.item.id : "run")),
		);
	const groups = [
		group("1", item("ask", 10, "user_message"), item("reply", 14)),
		group("2", item("next", 20, "user_message")),
	];
	const cardAt = (minute: number) =>
		linkCards([link("a", "here", "message", minute, "hi")], "here");

	test("puts a card between what was said before and after it", () => {
		const id = `fleet-link:a:${12 * MINUTE}`;
		expect(ids(withLinkCards(groups, cardAt(12), true))).toEqual([
			["ask", id, "reply"],
			["next"],
		]);
	});

	test("puts one from between two turns at the end of the first", () => {
		const id = `fleet-link:a:${16 * MINUTE}`;
		expect(ids(withLinkCards(groups, cardAt(16), true))[0]).toEqual([
			"ask",
			"reply",
			id,
		]);
	});

	test("leaves out one from before the first turn, and keeps the same turns", () => {
		expect(withLinkCards(groups, cardAt(7), true)).toBe(groups);
		expect(withLinkCards(groups, cardAt(4), false)).toBe(groups);
	});

	test("shows what was said just before a whole chat began", () => {
		expect(ids(withLinkCards(groups, cardAt(7), false))[0]).toEqual([
			`fleet-link:a:${7 * MINUTE}`,
			"ask",
			"reply",
		]);
	});

	test("shows one that began before the first turn and went on into it", () => {
		const cards = linkCards(
			[
				link("a", "here", "message", 8, "hi"),
				link("a", "here", "message", 11, "and"),
			],
			"here",
		);
		expect(ids(withLinkCards(groups, cards, true))[0]).toEqual([
			`fleet-link:a:${8 * MINUTE}`,
			"ask",
			"reply",
		]);
	});
});

describe("withCommandSenders", () => {
	const typed = (minute: number, text: string): TurnGroup => ({
		turnId: `turn-${minute}`,
		turn: null,
		entries: [
			{
				kind: "item",
				item: {
					id: `typed-${minute}`,
					kind: "user_message",
					startedAtMs: minute * MINUTE,
					content: [{ type: "text", text }],
				} as Item,
			},
		],
	});
	const senders = (links: FleetLink[], ...groups: TurnGroup[]) =>
		withCommandSenders(groups, links, "here").flatMap(({ entries }) =>
			entries.map((entry) =>
				entry.kind === "item"
					? (entry.item as unknown as { content: { sentBy?: string }[] })
							.content[0]?.sentBy
					: null,
			),
		);

	test("names the session that typed a command, and its card goes", () => {
		const links = [link("a", "here", "message", 1, "/build-wave build")];
		const groups = [typed(2, "/build-wave build")];
		const signed = withCommandSenders(groups, links, "here");
		expect(senders(links, ...groups)).toEqual(["a"]);
		const cards = markInChat(linkCards(links, "here"), signed);
		expect(withLinkCards(signed, cards, false)).toEqual(signed);
	});

	test("one link names one command, and only soon after it", () => {
		const links = [link("a", "here", "message", 1, "/compact")];
		const again = [typed(2, "/compact"), typed(3, "/compact")];
		expect(senders(links, ...again)).toEqual(["a", undefined]);
		expect(senders(links, typed(30, "/compact"))).toEqual([undefined]);
	});

	test("of two sessions that sent the same, the last before it typed it", () => {
		const links = [
			link("a", "here", "message", 1, "/compact"),
			link("b", "here", "message", 3, "/compact"),
		];
		expect(senders(links, typed(4, "/compact"))).toEqual(["b"]);
	});

	test("the card that goes is the one of the send it was named from", () => {
		const links = [0, 10, 12.03].map((minute) =>
			link("a", "here", "message", minute, "/compact"),
		);
		const groups = [typed(10, "/compact"), typed(12, "/compact")];
		const signed = withCommandSenders(groups, links, "here");
		const left = markInChat(linkCards(links, "here"), signed)
			.flatMap(({ lines }) => lines)
			.filter(({ isInChat }) => !isInChat);
		expect(left.map(({ at }) => at)).toEqual([0]);
	});

	test("leaves the user's own words, which a note names when they aren't the user's", () => {
		const links = [link("a", "here", "message", 1, "Use red")];
		expect(senders(links, typed(1, "Use red"))).toEqual([undefined]);
	});
});

describe("markInChat", () => {
	const said = (minute: number, text: string, sentBy?: string): TurnGroup => ({
		turnId: `turn-${minute}`,
		turn: null,
		entries: [
			{
				kind: "item",
				item: {
					id: `said-${minute}`,
					kind: "user_message",
					startedAtMs: minute * MINUTE,
					content: [{ type: "text", text, ...(sentBy && { sentBy }) }],
				} as Item,
			},
		],
	});
	const left = (links: FleetLink[], ...groups: TurnGroup[]) =>
		markInChat(linkCards(links, "here"), groups)
			.flatMap(({ lines }) => lines)
			.filter((line) => !line.isInChat)
			.map(({ at }) => at / MINUTE);
	const whole = link("a", "here", "message", 1, "Use red. Then stop.");
	const words = "Use red.\n\nThen stop.";

	test("marks what the chat shows under the sender's name, cut short or not", () => {
		const long = "Use red. ".repeat(50);
		const cut = link("a", "here", "message", 1, `${long.slice(0, 400)}…`);
		expect(left([whole], said(1, words, "a"))).toEqual([]);
		expect(left([cut], said(1, long, "a"))).toEqual([]);
	});

	test("a short message that ends in three dots is whole", () => {
		const dots = link("a", "here", "message", 1, "Use…");
		expect(left([dots], said(1, words, "a"))).toEqual([1]);
	});

	test("leaves one with no name over it, or another's", () => {
		expect(left([whole], said(1, words))).toEqual([1]);
		expect(left([whole], said(1, words, "b"))).toEqual([1]);
	});

	test("one message marks one line, the last sent before it", () => {
		const links = [1, 2, 3].map((minute) => ({
			...whole,
			at: minute * MINUTE,
		}));
		expect(left(links, said(2, words, "a"))).toEqual([1, 3]);
	});

	test("a card keeps its place for its other lines, and goes with its last", () => {
		const links = [
			link("a", "here", "message", 4, "hi"),
			{ ...whole, at: 8 * MINUTE },
		];
		const shown = said(10, words, "a");
		const kinds = (from: FleetLink[]) =>
			withLinkCards(
				[shown],
				markInChat(linkCards(from, "here"), [shown]),
				false,
			)[0]?.entries.length;
		expect(kinds(links)).toBe(2);
		expect(kinds(links.slice(1))).toBe(1);
	});
});
