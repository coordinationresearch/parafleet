import { Trans } from "@lingui/react/macro";
import { PASTED_TEXT_ACTION_CLASS } from "@superset/chat-ui/PastedTextCard";
import { cn } from "@superset/ui/utils";
import {
	type ReactNode,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

/** Its first four lines, and a press for the rest. Find in chat opens it with a `beforematch` event. */
export function FoldedText({ children }: { children: ReactNode }) {
	const textRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [clipped, setClipped] = useState(false);
	const textId = useId();
	useLayoutEffect(() => {
		const element = textRef.current;
		if (!element || open) return;
		const measure = () =>
			setClipped(element.scrollHeight > element.clientHeight + 1);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [open]);
	useEffect(() => {
		const element = textRef.current;
		const show = () => setOpen(true);
		element?.addEventListener("beforematch", show);
		return () => element?.removeEventListener("beforematch", show);
	}, []);
	return (
		<>
			<div
				className={cn(!open && "line-clamp-4")}
				data-folded-text={clipped && !open ? "" : undefined}
				id={textId}
				ref={textRef}
			>
				{children}
			</div>
			{(clipped || open) && (
				<button
					aria-controls={textId}
					aria-expanded={open}
					className={cn(
						PASTED_TEXT_ACTION_CLASS,
						"self-start text-muted-foreground text-xs",
					)}
					onClick={() => setOpen((value) => !value)}
					type="button"
				>
					{open ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
				</button>
			)}
		</>
	);
}
