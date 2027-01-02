export type RowDot = "failed" | "unread" | "new";

/** The one dot a row shows: a stopped agent's comes before an unread reply's, and that before a new session's. */
export function rowDot({
	isFailed,
	isUnread,
	isNew,
}: {
	isFailed: boolean;
	isUnread: boolean;
	isNew: boolean;
}): RowDot | null {
	if (isFailed) return "failed";
	if (isUnread) return "unread";
	return isNew ? "new" : null;
}
