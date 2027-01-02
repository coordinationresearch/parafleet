import { expect, test } from "bun:test";
import type { Item } from "@superset/chat/protocol";
import { machineMessage } from "./machineMessage";

const notice = (text?: string): Item => ({
	id: "notice-1",
	kind: "notice",
	noticeKind: "info",
	startedAtMs: 0,
	text,
});

test("names both Macs of a move, and keeps the whole note", () => {
	const note =
		"`away` moved this conversation from VStudio32 to Laptop at 17:26.\n\nThen carry on.";
	expect(machineMessage(notice(`Message from away: ${note}`))).toEqual({
		sender: "away",
		text: note,
		firstSentence:
			"`away` moved this conversation from VStudio32 to Laptop at 17:26.",
		move: { from: "VStudio32", to: "Laptop" },
	});
});

test("reads a move that names only the new Mac, and one that came back", () => {
	const move = (words: string) =>
		machineMessage(notice(`Message from away: ${words}`))?.move;
	expect(
		move("Laptop went away at 9:10, so `away` moved this session to Mac64."),
	).toEqual({ from: null, to: "Mac64" });
	expect(
		move("So `away` moved this session back from Mac64 to Laptop."),
	).toEqual({ from: "Mac64", to: "Laptop" });
	expect(move("`away` moved this session to laptop.local, at 9:10.")).toEqual(
		{ from: null, to: "laptop.local" },
	);
});

test("gives any other sender's first sentence", () => {
	expect(
		machineMessage(
			notice("Message from Fleet: The login expired (v2.1). Continue."),
		),
	).toMatchObject({
		sender: "Fleet",
		firstSentence: "The login expired (v2.1).",
		move: null,
	});
});

test("leaves other notices alone", () => {
	for (const text of [
		undefined,
		"Model changed to Opus",
		"Message from another session: builder",
		"Auto-advanced by Fleet: say build",
	])
		expect(machineMessage(notice(text))).toBeNull();
	expect(
		machineMessage({
			...notice("Message from Fleet: The handoff failed."),
			noticeKind: "error",
		} as Item),
	).toBeNull();
});
