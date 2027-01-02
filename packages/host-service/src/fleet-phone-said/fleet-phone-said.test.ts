import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DurableEvent } from "@superset/chat/protocol";
import { FLEET_SENT_FROM_HEADER } from "@superset/shared/fleet-sent-by";
import { Hono } from "hono";
import {
	markPhoneSaid,
	readSentFrom,
	rememberPhoneWords,
} from "./fleet-phone-said";

const dir = mkdtempSync(join(tmpdir(), "phone-said-"));
afterAll(() => rmSync(dir, { recursive: true }));

const SENT_AT = 1_000_000;
const message = (text: string, startedAtMs: number) =>
	({
		type: "item",
		turnId: "t",
		item: {
			id: "m",
			kind: "user_message",
			startedAtMs,
			content: [{ type: "text", text }],
		},
	}) as unknown as DurableEvent;

async function send(
	sessionId: string,
	text: string,
	headers: Record<string, string>,
	fails = false,
) {
	const app = new Hono().use("*", readSentFrom);
	app.post("/", (c) => {
		const forget = rememberPhoneWords(sessionId, text, { dir, now: SENT_AT });
		if (fails) forget();
		return c.text("");
	});
	await app.request("/", { method: "POST", headers });
}

const isMarked = (text: string, at: number, sessionId = "s-1") =>
	JSON.stringify(markPhoneSaid([message(text, at)], sessionId, dir)).includes(
		'"sentFrom":"phone"',
	);

test("only the message the user sent from the user's phone is marked", async () => {
	await send("s-1", "Ship it\n\nplease ", {
		[FLEET_SENT_FROM_HEADER]: "phone",
	});
	await send("s-1", "From the Mac", {});
	expect(isMarked("Ship it\n\nplease", SENT_AT + 400)).toBe(true);
	expect(isMarked("From the Mac", SENT_AT + 400)).toBe(false);
	expect(isMarked("Ship it\n\nplease", SENT_AT + 400, "s-2")).toBe(false);
	expect(isMarked("Ship it\n\nplease", SENT_AT + 3_600_000)).toBe(false);
	expect(isMarked("Ship it\n\nplease", SENT_AT - 3_600_000)).toBe(false);
});

test("a session id can't name a file elsewhere", async () => {
	await send("../s-3", "Hello", { [FLEET_SENT_FROM_HEADER]: "phone" });
	expect(isMarked("Hello", SENT_AT, "../s-3")).toBe(false);
});

test("the same words typed on the Mac later are the user's Mac's", async () => {
	await send("s-4", "Continue", { [FLEET_SENT_FROM_HEADER]: "phone" });
	const marked = markPhoneSaid(
		[message("Continue", SENT_AT + 400), message("Continue", SENT_AT + 9_000)],
		"s-4",
		dir,
	).map((event) => JSON.stringify(event).includes("sentFrom"));
	expect(marked).toEqual([true, false]);
});

test("words that never went mark nothing", async () => {
	await send("s-5", "Continue", { [FLEET_SENT_FROM_HEADER]: "phone" }, true);
	expect(isMarked("Continue", SENT_AT + 400, "s-5")).toBe(false);
});
