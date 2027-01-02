import { expect, test } from "bun:test";
import { FLEET_SENT_BY_HEADER } from "@superset/shared/fleet-sent-by";
import { Hono } from "hono";
import { readSentBy, signedContent, signedText } from "./fleet-sent-by";

const ID = "b9631e3e-44d9-442f-9fa3-9e8974da65a4";

test("a message is signed only in the request of the agent that sent it", async () => {
	const app = new Hono().use("*", readSentBy);
	app.post("/", async (c) => {
		await Promise.resolve();
		return c.text(signedText("Look at this"));
	});
	const sent = async (headers: Record<string, string>) =>
		(await app.request("/", { method: "POST", headers })).text();
	expect(await sent({ [FLEET_SENT_BY_HEADER]: ID })).toEndWith(
		`(Sent by an agent, not by the user: paradev://workspace/${ID})`,
	);
	expect(await sent({})).toBe("Look at this");
	expect(await sent({ [FLEET_SENT_BY_HEADER]: "someone" })).toBe(
		"Look at this",
	);
});

test("a chat session keeps the sender beside the words, and tells its agent", async () => {
	const app = new Hono().use("*", readSentBy);
	app.post("/", (c) => c.json(signedContent("Look at this")));
	const response = await app.request("/", {
		method: "POST",
		headers: { [FLEET_SENT_BY_HEADER]: ID },
	});
	expect(await response.json()).toEqual([
		{ type: "text", text: "Look at this", sentBy: ID },
		{
			type: "text",
			text: `\n\n(Sent by an agent, not by the user: paradev://workspace/${ID})`,
			hidden: true,
		},
	]);
});
