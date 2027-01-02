import { cn } from "@superset/ui/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { HtmlPreviewFrame } from "../HtmlPreview";
import { type CardTheme, cardDocument } from "./utils/cardDocument";

function readTheme(element: HTMLElement): CardTheme {
	const style = getComputedStyle(element);
	return {
		scheme: element.closest(".dark") ? "dark" : "light",
		text: style.color,
		font: style.fontFamily,
	};
}

const isSame = (a: CardTheme | null, b: CardTheme) =>
	a?.scheme === b.scheme && a.text === b.text && a.font === b.font;

/**
 * Fleet: a `card` fence, drawn in the reply as if the chat had drawn it: no
 * frame, no toolbar, the chat's own colors. It runs in the HTML preview's
 * sandbox, with no network and no way into the app.
 */
export function InlineCard({
	html,
	title,
	toUrl,
	className,
}: {
	html: string;
	title: string;
	/** The address a frame loads the page from. */
	toUrl: (document: string) => string;
	className?: string;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const [theme, setTheme] = useState<CardTheme | null>(null);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const read = () => {
			const next = readTheme(element);
			setTheme((current) => (isSame(current, next) ? current : next));
		};
		read();
		const observer = new MutationObserver(read);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class", "style"],
		});
		return () => observer.disconnect();
	}, []);
	const src = useMemo(
		() => (theme ? toUrl(cardDocument(html, theme)) : null),
		[html, theme, toUrl],
	);
	return (
		<div className={cn("mb-2", className)} data-inline-card ref={ref}>
			{theme && src ? (
				<HtmlPreviewFrame
					inline={theme.scheme}
					src={src}
					title={title}
					zoom="fit"
				/>
			) : (
				<InlineCardPlaceholder />
			)}
		</div>
	);
}

/** Where a card is on its way, in place of its half-written code. */
export function InlineCardPlaceholder() {
	return (
		<div
			aria-hidden
			className="h-20 animate-pulse rounded-[var(--radius-chat,0.75rem)] bg-foreground/[0.05] motion-reduce:animate-none"
		/>
	);
}
