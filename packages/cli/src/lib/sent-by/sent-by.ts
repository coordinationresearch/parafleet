import { AGENT_ENV_VARS } from "@superset/cli-framework";
import {
	FLEET_SENT_BY_HEADER,
	FLEET_SENT_FROM_HEADER,
	isWorkspaceId,
	SENT_BY_SSH_ENV,
	SENT_FROM_ENV,
} from "@superset/shared/fleet-sent-by";

const SENDS = new Set(["terminal.send", "sessions.send"]);
const AGENT_MARKS = [
	...AGENT_ENV_VARS.filter((name) => name !== "CI"),
	"SUPERSET_AGENT_ID",
	"AI_AGENT",
	"CODEX_THREAD_ID",
	"CODEX_CI",
];

type Env = Record<string, string | undefined>;

/** The workspace whose agent runs this CLI, or undefined for a person. */
function callingWorkspace(env: Env, isTyped: boolean): string | undefined {
	if (env.SUPERSET_WORKSPACE_ID) {
		return AGENT_MARKS.some((name) => env[name])
			? env.SUPERSET_WORKSPACE_ID
			: undefined;
	}
	// SSH carries none of an agent's marks. A person there types at a terminal.
	return env.SSH_CONNECTION && !isTyped ? env[SENT_BY_SSH_ENV] : undefined;
}

/** The header that says who a message comes from: an agent's session, or the user on the user's phone. */
export function sentByHeader(
	operations: readonly { path: string }[],
	env: Env = process.env,
	isTyped: boolean = process.stdin.isTTY === true,
): Record<string, string> {
	if (!operations.some(({ path }) => SENDS.has(path))) return {};
	if (env[SENT_FROM_ENV] === "phone")
		return { [FLEET_SENT_FROM_HEADER]: "phone" };
	const workspaceId = callingWorkspace(env, isTyped)?.trim();
	return isWorkspaceId(workspaceId)
		? { [FLEET_SENT_BY_HEADER]: workspaceId }
		: {};
}
