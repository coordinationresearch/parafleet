import { AsyncLocalStorage } from "node:async_hooks";
import type { UserContent } from "@superset/chat/protocol";
import {
	FLEET_SENT_BY_HEADER,
	isWorkspaceId,
	sentByNote,
	withSentBy,
} from "@superset/shared/fleet-sent-by";
import type { MiddlewareHandler } from "hono";

const requestSentBy = new AsyncLocalStorage<string>();

export const readSentBy: MiddlewareHandler = (c, next) => {
	const workspaceId = c.req.header(FLEET_SENT_BY_HEADER);
	return isWorkspaceId(workspaceId)
		? requestSentBy.run(workspaceId, next)
		: next();
};

/** What to type to an agent for this request's message: signed, when another agent sent it. */
export const signedText = (text: string) =>
	withSentBy(text, requestSentBy.getStore());

/** The same for a chat session, which keeps the sender beside the words. */
export function signedContent(text: string): UserContent[] {
	const sentBy = requestSentBy.getStore();
	const note = sentByNote(text, sentBy);
	return note
		? [
				{ type: "text", text, sentBy },
				{ type: "text", text: `\n\n${note}`, hidden: true },
			]
		: [{ type: "text", text }];
}
