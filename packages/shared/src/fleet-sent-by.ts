/** The workspace whose agent sends a message. For display only: a caller can forge it, so it must never grant access. */
export const FLEET_SENT_BY_HEADER = "x-fleet-sent-by";

/** macOS's ssh and sshd pass `LC_*` on by default, so this reaches a CLI that an agent runs on another Mac. */
export const SENT_BY_SSH_ENV = "LC_PARADEV_WORKSPACE_ID";

/** Where the user typed a message: "phone", from Fleet's phone app. For display only too. */
export const FLEET_SENT_FROM_HEADER = "x-fleet-sent-from";
/** Fleet sets it on the CLI that types a message from its phone app. */
export const SENT_FROM_ENV = "PARADEV_SENT_FROM";

const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const WHOLE_ID = new RegExp(`^${ID}$`);
const NOTE = new RegExp(
	`(?<=\\S\\n\\n)\\(Sent by an agent, not by the user: paradev://workspace/(${ID})\\)\\s*$`,
);
/** Fleet's own notes, which already say who sent a message and are read at its end. */
const OTHER_NOTE =
	/\((?:Sent by (?:~\/Desktop\/Agents\/|the \w+ watcher|mac-recovery)|(?:Sent|Said) (?:from|via|on|in) (?:a )?(?:Para)?Fleet\b|(?:Your recommendation|Suggested answer), (?:sent via|said on|picked) |Started by Fleet's |This answers ")[^()]*\)\s*$/;
/** An agent reads these as a command, or a menu takes them as its choice. */
const NOT_A_MESSAGE = /^(?:[/!]|.{0,2}$)/;

export const isWorkspaceId = (value: unknown): value is string =>
	typeof value === "string" && WHOLE_ID.test(value);

/** The line that tells a message's reader which session sent it, or null for words that must go as they are. */
export function sentByNote(
	text: string,
	workspaceId: string | undefined,
): string | null {
	const words = text.trim();
	if (
		!isWorkspaceId(workspaceId) ||
		NOT_A_MESSAGE.test(words) ||
		NOTE.test(words) ||
		OTHER_NOTE.test(words)
	) {
		return null;
	}
	return `(Sent by an agent, not by the user: paradev://workspace/${workspaceId})`;
}

/** The message with that line at its end, where the chat reads it back. */
export function withSentBy(
	text: string,
	workspaceId: string | undefined,
): string {
	const note = sentByNote(text, workspaceId);
	return note ? `${text.trimEnd()}\n\n${note}` : text;
}

/** The message without that line, and the workspace it names. */
export function splitSentBy(text: string): { text: string; sentBy?: string } {
	const note = NOTE.exec(text);
	const words = note ? text.slice(0, note.index).trimEnd() : "";
	return note?.[1] && words ? { text: words, sentBy: note[1] } : { text };
}
