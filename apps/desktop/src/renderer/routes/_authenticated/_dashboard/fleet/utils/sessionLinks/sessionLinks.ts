import type { TimelineEntry, TurnGroup } from "@superset/chat/core";
import type { Item, UserMessage } from "@superset/chat/protocol";
import type { FleetLink } from "shared/types/fleet-links";
import { messageSentBy } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/utils/messageSentBy";

/** Closer together than this, what two sessions said is one card. */
const ONE_CARD_MS = 5 * 60_000;

/** The kind of a card's row among the chat's own items. */
export const FLEET_LINK = "fleet_link";

export interface LinkCardLine {
	/** "owner" when the user mentioned this session there, "in" for its agent's message here, "out" for one sent from here. */
	kind: "owner" | "in" | "out";
	at: number;
	text: string;
	/** The chat has the message itself, under its sender's name. */
	isInChat?: true;
}

export interface LinkCard {
	/** The ID of its place in the chat, the same while lines are added. */
	id: string;
	sessionId: string;
	at: number;
	lines: LinkCardLine[];
}

/** Whether a link counts on the side it points at. An agent can look at every session there is. */
const isSeenThere = ({ kind }: FleetLink) =>
	kind === "mention" || kind === "message";

/** The sessions linked with this one: those it talked with, then those its agent only named or read, each newest first. */
export function linkedSessions(
	links: readonly FleetLink[],
	workspaceId: string,
): string[] {
	const talked = new Map<string, number>();
	const noted = new Map<string, number>();
	for (const link of links) {
		const other =
			link.from === workspaceId
				? link.to
				: link.to === workspaceId && isSeenThere(link)
					? link.from
					: null;
		if (other === null || other === workspaceId) continue;
		const last = isSeenThere(link) ? talked : noted;
		last.set(other, Math.max(last.get(other) ?? 0, link.at));
	}
	const newest = (last: Map<string, number>) =>
		[...last].sort(([, a], [, b]) => b - a).map(([id]) => id);
	return [...new Set([...newest(talked), ...newest(noted)])];
}

const oneLine = (text: string) => text.trim().split(/\s+/).join(" ");

/** What this session and others said to each other, oldest first. The user's own "@" here already shows in the user's message. */
export function linkCards(
	links: readonly FleetLink[],
	workspaceId: string,
): LinkCard[] {
	const cards: LinkCard[] = [];
	const open = new Map<string, LinkCard>();
	for (const link of [...links].sort((a, b) => a.at - b.at)) {
		if (!isSeenThere(link) || link.from === link.to) continue;
		const isOut = link.from === workspaceId;
		if (isOut ? link.kind === "mention" : link.to !== workspaceId) continue;
		const sessionId = isOut ? link.to : link.from;
		const line: LinkCardLine = {
			kind: isOut ? "out" : link.kind === "mention" ? "owner" : "in",
			at: link.at,
			text: link.text,
		};
		const last = open.get(sessionId);
		const lastAt = last?.lines.at(-1)?.at;
		if (last && lastAt !== undefined && link.at - lastAt < ONE_CARD_MS) {
			last.lines.push(line);
			continue;
		}
		const card = {
			id: `fleet-link:${sessionId}:${link.at}`,
			sessionId,
			at: link.at,
			lines: [line],
		};
		cards.push(card);
		open.set(sessionId, card);
	}
	return cards;
}

const startOf = (entry: TimelineEntry): number =>
	entry.kind === "tool_run"
		? (entry.items[0]?.startedAtMs ?? 0)
		: entry.item.startedAtMs;

const groupStart = ({ turn, entries }: TurnGroup): number =>
	turn?.startedAtMs ?? (entries[0] ? startOf(entries[0]) : 0);

/** Two Macs' clocks can differ by this much. */
const CLOCK_MS = 5000;

/** Fleet's linklog.py keeps this much of a longer message, then "…". */
const CUT_LENGTH = 400;

const isSame = (logged: string, text: string): boolean =>
	logged.length >= CUT_LENGTH && logged.endsWith("…")
		? text.startsWith(oneLine(logged.slice(0, -1)))
		: text === oneLine(logged);

const messageText = ({ content }: UserMessage): string =>
	oneLine(
		content.map((part) => (part.type === "text" ? part.text : "")).join(" "),
	);

const messagesOf = (groups: readonly TurnGroup[]): UserMessage[] =>
	groups
		.flatMap(({ entries }) => entries)
		.flatMap((entry) =>
			entry.kind === "item" && entry.item.kind === "user_message"
				? [entry.item as UserMessage]
				: [],
		);

/** A busy agent takes a command late. The same one long after is the user's own. */
const TAKEN_MS = 10 * 60_000;

/**
 * The turns with each command another session typed here under that session's
 * name. A command goes in without the note that names a message's sender, so
 * only the links know it.
 */
export function withCommandSenders(
	groups: TurnGroup[],
	links: readonly FleetLink[],
	workspaceId: string,
): TurnGroup[] {
	const sent = links
		.filter(
			({ kind, from, to, text }) =>
				kind === "message" &&
				to === workspaceId &&
				from !== workspaceId &&
				/^[/!]/.test(text),
		)
		.sort((a, b) => a.at - b.at);
	if (sent.length === 0) return groups;
	const senders = new Map<Item, { sentBy: string; sentAt: number }>();
	for (const message of messagesOf(groups)) {
		if (messageSentBy(message)) continue;
		const text = messageText(message);
		const same = sent.filter(
			(link) =>
				link.at >= message.startedAtMs - TAKEN_MS &&
				link.at <= message.startedAtMs + CLOCK_MS &&
				isSame(link.text, text),
		);
		const link =
			same.findLast(({ at }) => at <= message.startedAtMs) ?? same[0];
		if (!link) continue;
		sent.splice(sent.indexOf(link), 1);
		senders.set(message, { sentBy: link.from, sentAt: link.at });
	}
	return groups.map((group) => {
		const isSigned = group.entries.some(
			(entry) => entry.kind === "item" && senders.has(entry.item),
		);
		if (!isSigned) return group;
		const entries = group.entries.map((entry) => {
			const sender = entry.kind === "item" && senders.get(entry.item);
			if (entry.kind !== "item" || !sender) return entry;
			const message = entry.item as UserMessage;
			const content = message.content.map((part) =>
				part.type === "text" ? { ...part, ...sender } : part,
			);
			return { ...entry, item: { ...message, content } };
		});
		return { ...group, entries };
	});
}

/** The cards, with each line marked that the chat has as a message of its own. One message marks one line. */
export function markInChat(
	cards: readonly LinkCard[],
	groups: readonly TurnGroup[],
): LinkCard[] {
	const marked = new Set<LinkCardLine>();
	for (const message of messagesOf(groups).reverse()) {
		const sender = messageSentBy(message);
		if (!sender) continue;
		const text = messageText(message);
		const sentAt = message.content
			.map((part) => part.type === "text" && part.sentAt)
			.find(Boolean);
		const line = cards
			.filter(({ sessionId }) => sessionId === sender)
			.flatMap(({ lines }) => lines)
			.findLast(
				(line) =>
					line.kind === "in" &&
					line.text !== "" &&
					!marked.has(line) &&
					(sentAt
						? line.at === sentAt
						: line.at <= message.startedAtMs + CLOCK_MS) &&
					isSame(line.text, text),
			);
		if (line) marked.add(line);
	}
	return cards.map((card) =>
		card.lines.some((line) => marked.has(line))
			? {
					...card,
					lines: card.lines.map((line) =>
						marked.has(line) ? { ...line, isInChat: true } : line,
					),
				}
			: card,
	);
}

/**
 * The turns with each card where it happened. One that ended before the first
 * turn here waits until that part of the chat is loaded. In a chat with nothing
 * older, what was said just before it began is in its first turn.
 */
export function withLinkCards(
	groups: TurnGroup[],
	cards: readonly LinkCard[],
	hasOlder: boolean,
): TurnGroup[] {
	const added = new Map<number, LinkCard[]>();
	const first = groups[0] ? groupStart(groups[0]) : Number.POSITIVE_INFINITY;
	const from = hasOlder ? first : first - ONE_CARD_MS;
	for (const card of cards) {
		if (card.lines.every((line) => line.isInChat)) continue;
		const reachesFirst = card.lines.some((line) => line.at >= from);
		const at = Math.max(
			groups.findLastIndex((group) => groupStart(group) <= card.at),
			reachesFirst ? 0 : -1,
		);
		if (at !== -1) added.set(at, [...(added.get(at) ?? []), card]);
	}
	if (added.size === 0) return groups;
	return groups.map((group, index) => {
		const here = added.get(index);
		if (!here) return group;
		const entries = [...group.entries];
		for (const card of here) {
			const after = entries.findLastIndex((entry) => startOf(entry) <= card.at);
			const item: Item = {
				id: card.id,
				kind: FLEET_LINK,
				startedAtMs: card.at,
			};
			entries.splice(after + 1, 0, { kind: "item", item });
		}
		return { ...group, entries };
	});
}
