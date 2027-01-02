import { fenceState } from "@superset/chat/core";
import {
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@superset/ui/table";
import { cn } from "@superset/ui/utils";
import type {
	ComponentProps,
	ElementType,
	FunctionComponent,
	ReactNode,
} from "react";
import { createElement, memo, useMemo } from "react";
import type { Components, ExtraProps, StreamdownProps } from "streamdown";
import { defaultRemarkPlugins, Streamdown } from "streamdown";
import { Callout } from "./components/Callout";
import { ChatTable } from "./components/ChatTable";
import { TABLE_CELL_CLASSNAME } from "./constants";
import { closeSpacedBold } from "./utils/closeSpacedBold";
import { withEmojiMarker } from "./utils/emojiMarker";
import {
	CALLOUT_ALLOWED_TAGS,
	CALLOUT_TAG,
	remarkCallouts,
} from "./utils/remarkCallouts";
import { separateOrderedLists } from "./utils/separateOrderedLists";

/**
 * Streamdown's `Components` is an intersection — per-tag props on one side, an
 * index signature on the other — so a renderer has to accept what either side
 * may pass. Only `className` is read; everything else is handed straight back
 * to the tag. `node` is the markdown AST node, which belongs to the renderer
 * rather than to the DOM.
 */
export type RendererProps = ExtraProps & {
	className?: unknown;
	children?: ReactNode;
};
type MarkdownRenderer = FunctionComponent<RendererProps>;

function ownClassName(className: unknown): string | null {
	return typeof className === "string" ? className : null;
}

function styled(tag: ElementType, classes?: string): MarkdownRenderer {
	return function StyledMarkdownElement({ node: _node, className, ...rest }) {
		return createElement(tag, {
			...rest,
			className: cn(classes, ownClassName(className)),
		});
	};
}

function Link({
	node: _node,
	className,
	children,
	href,
	...rest
}: RendererProps & ComponentProps<"a">) {
	return (
		<a
			href={href}
			rel="noreferrer"
			target="_blank"
			title={href}
			{...rest}
			className={cn(
				"text-link underline-offset-2 wrap-anywhere hover:text-link-hover hover:underline",
				ownClassName(className),
			)}
		>
			{children}
		</a>
	);
}

// A task item wears its checkbox where the marker would be.
const LIST_ITEM_CLASSNAME =
	"mb-1 [&.task-list-item]:list-none [&.task-list-item_input]:-ml-5 [&.task-list-item_input]:mr-[7px] [&.task-list-item_input]:accent-foreground [&.task-list-item_input]:dark:scheme-dark";
// Fleet: an emoji is its row's marker, so it stands where the dot would, and lines that wrap start past it.
const EMOJI_ITEM_CLASSNAME =
	"[ul>&]:-ml-5 [ul>&]:list-none [ul>&]:pl-[1.65em] [ul>&]:-indent-[1.65em] [&>*:not(:first-child)]:indent-0 [&_ol]:indent-0 [&_ul]:indent-0";

function ListItem({
	node: _node,
	className,
	children,
	...rest
}: RendererProps) {
	const marked = withEmojiMarker(children);
	return (
		<li
			{...rest}
			className={cn(
				LIST_ITEM_CLASSNAME,
				marked !== null && EMOJI_ITEM_CLASSNAME,
				ownClassName(className),
			)}
		>
			{marked ?? children}
		</li>
	);
}

function Rule() {
	return (
		<div className="py-2">
			<hr className="border-border" />
		</div>
	);
}

/**
 * How a chat renders agent markdown: a document's measured spacing in a
 * narrow column. Streamdown zeroes the first child's top margin and the last
 * child's bottom margin inside every root it renders, and a streamed message
 * is one root per block, so the space above an element is the surface's gap
 * and the extra room a heading or a rule asks for is padding, which that
 * reset leaves alone.
 */
export const chatMarkdownComponents = {
	p: styled("p", "mb-2 last:mb-0"),
	h1: styled("h1", "mb-2 pt-2 font-semibold text-lg"),
	h2: styled("h2", "mb-2 pt-2 font-semibold text-base"),
	h3: styled("h3", "mb-2 pt-1 font-semibold"),
	h4: styled("h4", "mb-1 pt-1 font-medium"),
	h5: styled("h5", "mb-1 font-semibold text-muted-foreground uppercase"),
	h6: styled(
		"h6",
		"mb-1 font-semibold text-muted-foreground text-xs uppercase",
	),
	ul: styled("ul", "mb-2 list-disc pl-5"),
	ol: styled("ol", "mb-2 list-decimal pl-5"),
	li: ListItem,
	a: Link,
	inlineCode: styled(
		"code",
		"rounded bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-xs",
	),
	blockquote: styled(
		"blockquote",
		"mb-2 border-border border-l-2 pl-3 text-muted-foreground",
	),
	table: (props: RendererProps) => (
		<ChatTable {...props} showCopyActions={false} />
	),
	thead: styled(TableHeader),
	tbody: styled(TableBody),
	tr: styled(TableRow, "border-border hover:bg-transparent"),
	th: styled(TableHead, cn(TABLE_CELL_CLASSNAME, "h-auto min-w-20")),
	td: styled(TableCell, TABLE_CELL_CLASSNAME),
	hr: Rule,
	[CALLOUT_TAG]: Callout,
} satisfies Components;

// The default placeholder href is blocked by Streamdown's URL filter, which
// shows a half-written link as "label [blocked]" until its URL closes.
const REMEND_OPTIONS = { linkMode: "text-only" } as const;
const LINK_SAFETY = { enabled: false };

/** For the root that opens a message: nothing above it to make room for. */
export const chatMarkdownFirstBlock = "[&>:first-child]:pt-0";

export type ChatMarkdownProps = {
	children: string;
	className?: string;
	/** Renderers a surface adds on top of the shared skin, such as its own code block. */
	components?: Components;
	allowedTags?: StreamdownProps["allowedTags"];
	/** Remark plugins a surface runs after Streamdown's own. */
	remarkPlugins?: NonNullable<StreamdownProps["remarkPlugins"]>;
	/** The text is finished, so an unclosed `*` or `**` is literal, not formatting still arriving. */
	complete?: boolean;
};

/** One block of agent markdown, rendered the way every chat surface does. */
export const ChatMarkdown = memo(function ChatMarkdown({
	children,
	className,
	components,
	allowedTags,
	remarkPlugins,
	complete = false,
}: ChatMarkdownProps): ReactNode {
	const merged = useMemo(
		() =>
			components
				? { ...chatMarkdownComponents, ...components }
				: chatMarkdownComponents,
		[components],
	);
	// Streamdown tells a code renderer its fence is still open only while
	// the text is animating; a block that ends inside a fence is exactly that.
	const fenceOpen = useMemo(() => fenceState(children).open, [children]);
	const markdown = useMemo(
		() => closeSpacedBold(separateOrderedLists(children)),
		[children],
	);
	const mergedRemarkPlugins = useMemo(
		() => [
			...Object.values(defaultRemarkPlugins),
			remarkCallouts,
			...(remarkPlugins ?? []),
		],
		[remarkPlugins],
	);
	const mergedAllowedTags = useMemo(
		() => ({ ...CALLOUT_ALLOWED_TAGS, ...allowedTags }),
		[allowedTags],
	);
	return (
		// The elements carry their own bottom margins, so Streamdown's
		// `space-y-4` between root children goes.
		<Streamdown
			className={cn("space-y-0 break-words", className)}
			components={merged}
			allowedTags={mergedAllowedTags}
			// Without `animated`, Streamdown moves every block update into a
			// transition, even the no-op one on mount: two extra commits per
			// block. The animation runs only while `isAnimating`, so none plays.
			animated={!fenceOpen}
			isAnimating={fenceOpen}
			linkSafety={LINK_SAFETY}
			mode="streaming"
			parseIncompleteMarkdown={!complete}
			remarkPlugins={mergedRemarkPlugins}
			remend={REMEND_OPTIONS}
		>
			{markdown}
		</Streamdown>
	);
});
