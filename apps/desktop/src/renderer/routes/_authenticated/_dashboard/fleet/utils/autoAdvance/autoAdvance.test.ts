import { expect, test } from "bun:test";
import type { Item } from "@superset/chat/protocol";
import { autoAdvance } from "./autoAdvance";

const notice = (text: string): Item =>
	({
		id: "n",
		kind: "notice",
		noticeKind: "info",
		startedAtMs: 0,
		text,
	}) as Item;
const read = (told: string) =>
	autoAdvance(notice(`Auto-advanced by Fleet: ${told}`));

test("a go-ahead is one short answer, with how long it waited and the rest behind it", () => {
	const told =
		"the user hasn't answered in 10 minutes, so go with your recommendation and build it now. The user can still pick another option.";
	expect(read(told)).toEqual({
		answer: "Go with your recommendation",
		waited: 10,
		instructions: told.replace(/^the user/, "The user"),
	});
	expect(
		read(
			"the user was at the user's desk and didn't answer within 5 minutes, so go with your recommendation.",
		)?.waited,
	).toBe(5);
	expect(
		read("the user's away until about 7 AM. Go with your recommendation.")?.waited,
	).toBe("away");
});

test.each([
	"yes",
	"Do not go with your recommendation. Wait for the review",
	"the user hasn't answered in 10 minutes, so don't go with your recommendation yet",
	"Check the logs in 10 minutes",
])("any other answer shows whole: %s", (told) => {
	expect(read(told)).toEqual({
		answer: told,
		waited: null,
		instructions: null,
	});
});

test("other notices stay as they are", () => {
	expect(autoAdvance(notice("Message from Fleet: hello"))).toBeNull();
	expect(
		autoAdvance(notice("The user asked about Auto-advanced by Fleet: x")),
	).toBeNull();
	expect(
		autoAdvance({
			id: "u",
			kind: "user_message",
			startedAtMs: 0,
			content: [{ type: "text", text: "Auto-advanced by Fleet: yes" }],
		} as Item),
	).toBeNull();
});
