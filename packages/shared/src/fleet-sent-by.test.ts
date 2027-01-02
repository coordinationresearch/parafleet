import { expect, test } from "bun:test";
import { splitSentBy, withSentBy } from "./fleet-sent-by";

const ID = "b9631e3e-44d9-442f-9fa3-9e8974da65a4";

test("a signed message reads back as its words and its sender", () => {
	const text = "Taking all the picks is slow.\n\n1. Make it instant.";
	const signed = withSentBy(`${text}\n`, ID);
	expect(signed).toBe(
		`${text}\n\n(Sent by an agent, not by the user: paradev://workspace/${ID})`,
	);
	expect(splitSentBy(signed)).toEqual({ text, sentBy: ID });
	expect(withSentBy(signed, ID)).toBe(signed);
});

test("a report with a heading or a closing aside is signed", () => {
	for (const text of [
		"## Review findings\n\nNone.",
		"The retry is still running. (Started yesterday.)",
	])
		expect(splitSentBy(withSentBy(text, ID))).toEqual({ text, sentBy: ID });
});

test("a command, a menu's choice and a message with Fleet's own note go as they are", () => {
	for (const text of [
		"/compact",
		"!ls",
		"1",
		"y\n",
		"",
		"Continue. (Sent by ~/Desktop/Agents/session-watch.)",
		"Yes (Your recommendation, sent via Fleet.)",
	])
		expect(withSentBy(text, ID)).toBe(text);
});

test("nobody signs without a workspace's ID", () => {
	for (const id of [undefined, "", "workspace", `${ID}) (x`])
		expect(withSentBy("Look at this", id)).toBe("Look at this");
});

test("words that only quote the line stay whole", () => {
	const note = withSentBy("Look at this", ID);
	for (const text of [
		`${note} is odd`,
		note.split("\n").at(-1) ?? "",
		note.replace("\n\n", "  "),
	])
		expect(splitSentBy(text)).toEqual({ text });
});
