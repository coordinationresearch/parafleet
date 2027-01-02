export type CalloutTone = "done" | "note" | "risk" | "failed";

/** The sanitizer drops any attribute it doesn't know, so a callout is a tag of its own. */
export const CALLOUT_TAG = "chat-callout";
export const CALLOUT_ALLOWED_TAGS = { [CALLOUT_TAG]: ["tone"] };

/** Our four words, and GitHub's five, which every model already writes. */
const TONES: Record<string, CalloutTone> = {
	DONE: "done",
	TIP: "done",
	NOTE: "note",
	IMPORTANT: "note",
	RISK: "risk",
	WARNING: "risk",
	FAILED: "failed",
	CAUTION: "failed",
};
const MARKER = /^\[!([A-Za-z]+)\][ \t]*(?:\n|$)?/;

export function calloutTone(value: unknown): CalloutTone {
	return value === "done" || value === "risk" || value === "failed"
		? value
		: "note";
}

interface MarkdownNode {
	type: string;
	value?: string;
	children?: MarkdownNode[];
	data?: { hName?: string; hProperties?: Record<string, string> };
}

function markCallout(quote: MarkdownNode) {
	const [paragraph] = quote.children ?? [];
	const [text] = paragraph?.children ?? [];
	if (paragraph?.type !== "paragraph" || text?.type !== "text") return;
	const match = MARKER.exec(text.value ?? "");
	const tone = match?.[1] ? TONES[match[1].toUpperCase()] : undefined;
	if (!match || !tone) return;
	text.value = (text.value ?? "").slice(match[0].length);
	if (text.value === "") paragraph.children?.shift();
	if (paragraph.children?.[0]?.type === "break") paragraph.children.shift();
	if (paragraph.children?.length === 0) quote.children?.shift();
	quote.data = { hName: CALLOUT_TAG, hProperties: { tone } };
}

/** Fleet: a quote that starts with `[!RISK]` is a colored box. */
export function remarkCallouts() {
	const visit = (node: MarkdownNode) => {
		if (node.type === "blockquote") markCallout(node);
		for (const child of node.children ?? []) visit(child);
	};
	return visit;
}
