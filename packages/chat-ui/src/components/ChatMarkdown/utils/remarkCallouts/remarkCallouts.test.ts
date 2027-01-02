import { expect, test } from "bun:test";
import { calloutTone, remarkCallouts } from "./remarkCallouts";

const quote = (...children: object[]) => ({
	type: "root",
	children: [
		{ type: "blockquote", children: [{ type: "paragraph", children }] },
	],
});
const text = (value: string) => ({ type: "text", value });
const run = (tree: ReturnType<typeof quote>) => {
	remarkCallouts()(tree);
	return tree.children[0] as {
		data?: unknown;
		children: { children: object[] }[];
	};
};
const box = (tone: string) => ({
	hName: "chat-callout",
	hProperties: { tone },
});

test("a quote with a state is a box without its marker", () => {
	const found = run(quote(text("[!RISK]\nSearch is slow.")));
	expect(found.data).toEqual(box("risk"));
	expect(found.children[0]?.children).toEqual([text("Search is slow.")]);
});

test("GitHub's words and any case work", () => {
	expect(run(quote(text("[!tip] a"))).data).toEqual(box("done"));
	expect(run(quote(text("[!CAUTION]\n"), text("a"))).data).toEqual(
		box("failed"),
	);
});

test("any other quote stays a quote", () => {
	expect(run(quote(text("[!LATER]\na"))).data).toBeUndefined();
	expect(run(quote(text("Plain"))).data).toBeUndefined();
});

test("a tone it doesn't know reads as a note", () => {
	expect(calloutTone("purple")).toBe("note");
});
