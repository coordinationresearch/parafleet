import { expect, test } from "bun:test";
import { summarize } from "./summarize";

const change = (key: string, value: unknown) => ({
	key,
	json: value === null ? null : JSON.stringify(value),
});
const tones = { Build: "ok", Later: "call" } as const;

test("the same answer is counted, in the page's order and color", () => {
	const changes = ["Build", "Later", "Build"].map((v, n) => change(`${n}`, v));
	expect(summarize(changes, tones)).toEqual({
		groups: [
			{ answer: "Build", count: 2, tone: "ok" },
			{ answer: "Later", count: 1, tone: "call" },
		],
		more: 0,
	});
});

test("a letter keeps its question's number, and has no color", () => {
	const changes = [change("Q1 Look", "A"), change("Q2 Size", "A")];
	expect(summarize(changes, tones).groups).toEqual([
		{ answer: "Q1 A", count: 1, tone: null },
		{ answer: "Q2 A", count: 1, tone: null },
	]);
});

test("notes, marks and removed values are only counted, after the answers", () => {
	const changes = [
		change("Marks", "Top left [2 9 28 15]: Too big"),
		change("old", null),
		change("1", "Build"),
	];
	expect(summarize(changes, tones).groups).toEqual([
		{ answer: "Build", count: 1, tone: "ok" },
		{ answer: null, count: 2, tone: null },
	]);
});

test("many different answers end in how many more there are", () => {
	const changes = ["a", "b", "c", "d", "e", "e"].map((v, n) =>
		change(`${n}`, v),
	);
	const { groups, more } = summarize(changes, {});
	expect(groups.map(({ answer }) => answer)).toEqual(["a", "b", "c"]);
	expect(more).toBe(3);
});

test("a page can't color a name every object has", () => {
	expect(
		summarize([change("1", "constructor")], {}).groups[0]?.tone,
	).toBeNull();
});
