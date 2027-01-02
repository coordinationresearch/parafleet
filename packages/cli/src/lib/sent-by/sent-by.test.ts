import { expect, test } from "bun:test";
import { sentByHeader } from "./sent-by";

const ID = "b9631e3e-44d9-442f-9fa3-9e8974da65a4";
const SEND = [{ path: "terminal.send" }];
const NAMED = { "x-fleet-sent-by": ID };

test("an agent's message names its session", () => {
	for (const mark of ["CLAUDECODE", "CODEX_THREAD_ID", "SUPERSET_AGENT_ID"])
		expect(
			sentByHeader(SEND, { SUPERSET_WORKSPACE_ID: ID, [mark]: "1" }, true),
		).toEqual(NAMED);
});

test("a person's message, and any other request, names no one", () => {
	expect(sentByHeader(SEND, { SUPERSET_WORKSPACE_ID: ID }, false)).toEqual({});
	expect(
		sentByHeader(
			[{ path: "terminal.writeInput" }],
			{ SUPERSET_WORKSPACE_ID: ID, CLAUDECODE: "1" },
			false,
		),
	).toEqual({});
});

test("over SSH the session comes with the connection, unless a person types there", () => {
	const env = { SSH_CONNECTION: "a 1 b 22", LC_PARADEV_WORKSPACE_ID: ID };
	expect(sentByHeader(SEND, env, false)).toEqual(NAMED);
	expect(sentByHeader(SEND, env, true)).toEqual({});
	expect(sentByHeader(SEND, { LC_PARADEV_WORKSPACE_ID: ID }, false)).toEqual(
		{},
	);
});

test("a message from the user's phone says so, and no agent signs it", () => {
	const env = {
		PARADEV_SENT_FROM: "phone",
		SUPERSET_WORKSPACE_ID: ID,
		CLAUDECODE: "1",
	};
	expect(sentByHeader(SEND, env, false)).toEqual({
		"x-fleet-sent-from": "phone",
	});
});
