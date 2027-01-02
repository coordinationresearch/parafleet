import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type {
	DurableEvent,
	UserContent,
	UserMessage,
} from "@superset/chat/protocol";
import { FLEET_SENT_FROM_HEADER } from "@superset/shared/fleet-sent-by";
import type { MiddlewareHandler } from "hono";

/**
 * One file for each agent session, with a line for each message the user sent it from
 * the user's phone: the time in ms and its words' digest. Fleet's sessionwatch/resume.py
 * writes the same lines for Codex, whose messages don't go through this host.
 */
const DIR = join(homedir(), ".local", "state", "fleet-phone-said");
const SESSION_ID = /^[\w-]{1,64}$/;
/** The agent's clock reads its message a moment off ours. */
const EARLY_MS = 10_000;
/** A busy agent takes a message late. The same words long after are another message. */
const LATE_MS = 10 * 60_000;

const requestFromPhone = new AsyncLocalStorage<true>();

export const readSentFrom: MiddlewareHandler = (c, next) =>
	c.req.header(FLEET_SENT_FROM_HEADER) === "phone"
		? requestFromPhone.run(true, next)
		: next();

const digest = (text: string) =>
	createHash("sha256")
		.update(text.split(/\s+/).filter(Boolean).join(" "))
		.digest("hex");

/** A chat session keeps it beside the words. */
export const phoneContent = (content: UserContent[]): UserContent[] =>
	requestFromPhone.getStore()
		? content.map((part) =>
				part.type === "text" ? { ...part, sentFrom: "phone" } : part,
			)
		: content;

/**
 * Written before the words go, so the chat never reads them first. What it
 * returns takes the line back, for words that never went.
 */
export function rememberPhoneWords(
	sessionId: string | undefined,
	text: string,
	{ dir = DIR, now = Date.now() } = {},
): () => void {
	if (!requestFromPhone.getStore() || !SESSION_ID.test(sessionId ?? ""))
		return () => {};
	const line = `${now} ${digest(text)}`;
	const write = (words: string) => {
		try {
			mkdirSync(dir, { recursive: true });
			appendFileSync(join(dir, `${sessionId}`), `${words}\n`);
		} catch (error) {
			console.warn("[fleet-phone-said] not written", error);
		}
	};
	write(line);
	return () => write(`${line} unsent`);
}

/** The times each text was sent from the user's phone, by its digest, oldest first. */
function saidFromPhone(dir: string, sessionId: string): Map<string, number[]> {
	const said = new Map<string, number[]>();
	let lines: string[];
	try {
		lines = readFileSync(join(dir, sessionId), "utf8").split("\n");
	} catch {
		return said;
	}
	for (const line of lines) {
		const [at, words, unsent] = line.split(" ");
		if (!words) continue;
		const times = said.get(words) ?? [];
		if (unsent) times.splice(times.indexOf(Number(at)), 1);
		else times.push(Number(at));
		said.set(words, times);
	}
	return said;
}

/** The events with `sentFrom` on each message the user typed on the user's phone: one for each time the user sent it. */
export function markPhoneSaid(
	events: readonly DurableEvent[],
	sessionId: string | null | undefined,
	dir = DIR,
): DurableEvent[] {
	if (!sessionId || !SESSION_ID.test(sessionId)) return [...events];
	const said = saidFromPhone(dir, sessionId);
	if (said.size === 0) return [...events];
	return events.map((event) => {
		if (event.type !== "item" || event.item.kind !== "user_message")
			return event;
		const message = event.item as UserMessage;
		const content = message.content.map((part) => {
			if (part.type !== "text") return part;
			const times = said.get(digest(part.text)) ?? [];
			const match = times.findIndex((at) => {
				const late = message.startedAtMs - at;
				return late >= -EARLY_MS && late <= LATE_MS;
			});
			if (match < 0) return part;
			times.splice(match, 1);
			return { ...part, sentFrom: "phone" };
		});
		return { ...event, item: { ...message, content } };
	});
}
