import type { FolderStage } from "../orderSidebar";
import { type Priority, readName } from "../queue";
import { splitEmoji } from "../splitEmoji";
import { KIND_LABEL } from "../stageCounts";

const MARK_LABEL: Record<Priority, string> = {
	urgent: "Urgent",
	high: "Important",
};

export interface StripIcon {
	/** The emoji its own name starts with. Without one the icon is its project's. */
	emoji: string | undefined;
	stage: FolderStage | null;
	priority: Priority | null;
	/** Its name without the emoji, stage and mark. */
	title: string;
	/** What a screen reader says: its name, stage and mark. */
	label: string;
}

/** A session in the narrow sidebar, which has no room for its name. `filed` is its folder's stage. */
export function stripIcon(name: string, filed: FolderStage | null): StripIcon {
	const { priority, stage: named, title: own } = readName(name);
	const { emoji, title } = splitEmoji(own);
	const stage = filed ?? named;
	return {
		emoji,
		stage,
		priority,
		title: title || own,
		label: [
			title || own,
			stage && stage !== "pinned" && KIND_LABEL[stage],
			priority && MARK_LABEL[priority],
		]
			.filter(Boolean)
			.join(", "),
	};
}
