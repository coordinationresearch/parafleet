import { expect, test } from "bun:test";
import { rowDot } from "./rowDot";

test("red comes before blue, and blue before green", () => {
	const all = { isFailed: true, isUnread: true, isNew: true };
	expect(rowDot(all)).toBe("failed");
	expect(rowDot({ ...all, isFailed: false })).toBe("unread");
	expect(rowDot({ ...all, isFailed: false, isUnread: false })).toBe("new");
	expect(rowDot({ isFailed: false, isUnread: false, isNew: false })).toBeNull();
});
