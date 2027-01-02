import type { UserMessage } from "@superset/chat/protocol";

type Content = Pick<UserMessage, "content">;

/** The workspace of the session whose agent sent this message in the user's place. */
export function messageSentBy({ content }: Content): string | undefined {
	for (const part of content) {
		if (part.type === "text" && typeof part.sentBy === "string")
			return part.sentBy;
	}
}

/** The user typed it in Fleet's phone app. */
export function isFromPhone({ content }: Content): boolean {
	return content.some(
		(part) => part.type === "text" && part.sentFrom === "phone",
	);
}
