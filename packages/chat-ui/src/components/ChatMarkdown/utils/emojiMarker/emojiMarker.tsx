import { cloneElement, isValidElement, type ReactNode } from "react";

const EMOJI =
	/^(?![©®™])(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)/u;
const GRAPHEMES = new Intl.Segmenter();

/** An emoji's width changes with the text size, so it gets a slot as wide as the row's indent. */
function marked(text: string): ReactNode | null {
	const words = text.trimStart();
	if (!EMOJI.test(words)) return null;
	const [first] = GRAPHEMES.segment(words);
	if (!first) return null;
	return [
		<span
			className="inline-block w-[1.65em] whitespace-pre indent-0"
			key="marker"
		>{`${first.segment} `}</span>,
		words.slice(first.segment.length).trimStart(),
	];
}

/** Whether `node` has no words, so the row's first ones come later. */
function isBlank(node: ReactNode): boolean {
	return (
		node === null ||
		node === undefined ||
		typeof node === "boolean" ||
		(typeof node === "string" && node.trim() === "")
	);
}

/**
 * A list row's children with the emoji they start with in a slot of its own,
 * or null when they start with anything else.
 */
export function withEmojiMarker(children: ReactNode): ReactNode | null {
	if (typeof children === "string") return marked(children);
	if (Array.isArray(children)) {
		const at = children.findIndex((child) => !isBlank(child));
		if (at < 0) return null;
		const first = withEmojiMarker(children[at]);
		return first === null ? null : children.with(at, first);
	}
	if (isValidElement<{ children?: ReactNode }>(children)) {
		const inside = withEmojiMarker(children.props.children);
		return inside === null ? null : cloneElement(children, undefined, inside);
	}
	return null;
}
