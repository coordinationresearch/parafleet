import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * For the sidebar's scroll box. The strip starts at the top, or as far down as
 * the open session's icon needs, and the wide sidebar goes back to where it was.
 */
export function useStripScroll(
	isStrip: boolean,
): RefObject<HTMLDivElement | null> {
	const box = useRef<HTMLDivElement>(null);
	const wideTop = useRef(0);
	useLayoutEffect(() => {
		const element = box.current;
		if (!element) return;
		if (isStrip) {
			element.scrollTop = 0;
			element
				.querySelector("[data-fleet-row]:has([aria-current=page])")
				?.scrollIntoView({ block: "nearest" });
			return;
		}
		element.scrollTop = wideTop.current;
		const remember = () => {
			wideTop.current = element.scrollTop;
		};
		element.addEventListener("scroll", remember, { passive: true });
		return () => element.removeEventListener("scroll", remember);
	}, [isStrip]);
	return box;
}
