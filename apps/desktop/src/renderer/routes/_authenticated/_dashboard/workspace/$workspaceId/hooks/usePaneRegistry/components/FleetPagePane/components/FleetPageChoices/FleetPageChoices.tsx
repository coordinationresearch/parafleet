import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { CheckIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { FLEET_GLASS_CLASSNAME } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetChatBox";
import { FleetKeys } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetKeys";
import type { FleetPageChange, FleetPageTone } from "shared/types/fleet-pages";
import { type PageChoicesState, SETTLE_MS } from "../../utils/pageChoices";
import { asPlainText } from "./utils/asPlainText";
import { summarize } from "./utils/summarize";

const DOTS: Record<FleetPageTone, string> = {
	ok: "bg-green-500",
	call: "bg-amber-500",
	bad: "bg-red-500",
};

/** A Send that takes this long isn't called sent before it is. */
const SLOW_MS = 1_500;

export interface FleetPageChoicesProps extends PageChoicesState {
	onSend: (changes: FleetPageChange[]) => void;
	/** How long the list has to stay the same before it can be sent. */
	settleMs?: number;
}

/** What a Send would take from the page, and the only way to send it. */
export function FleetPageChoices({
	changes,
	tones,
	isWaiting,
	isSending,
	isPressed,
	outcome,
	error,
	onSend,
	settleMs = SETTLE_MS,
}: FleetPageChoicesProps) {
	const { t } = useLingui();
	const keys = useHotkeyDisplay("FLEET_SEND_PAGE");
	const listId = useId();
	const list = JSON.stringify(changes);
	const [settled, setSettled] = useState<string | null>(null);
	const [isOpen, setIsOpen] = useState(false);
	const [isSlow, setIsSlow] = useState(false);
	// A page can change a value as the user presses, so each new list starts with the
	// button off in the same draw.
	const isSettled = settled === list;

	useEffect(() => {
		const timer = setTimeout(() => setSettled(list), settleMs);
		return () => clearTimeout(timer);
	}, [list, settleMs]);

	useEffect(() => {
		setIsSlow(false);
		if (!isSending) return;
		const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
		return () => clearTimeout(timer);
	}, [isSending]);

	// The user's press shows at once. One that fails brings the list back.
	const hasChanges = changes.length > 0 && !isSending;
	if (!hasChanges && !isSending && !outcome && !error) return null;

	const { groups, more } = summarize(changes, tones);
	const note =
		error === "send" ? (
			<Trans>This couldn't be sent. Try again.</Trans>
		) : error === "quota_exceeded" ? (
			<Trans>This page has no room left to save your last change</Trans>
		) : error === "rate_limited" ? (
			<Trans>This page saved too often, so your last change wasn't saved</Trans>
		) : error === "revoked" ? (
			<Trans>This page can't save here any more. Open it again.</Trans>
		) : error ? (
			<Trans>Your last change on this page wasn't saved</Trans>
		) : hasChanges ? null : isSending && isSlow ? (
			<Trans>Sending…</Trans>
		) : outcome === "unsent" ? (
			<Trans>Saved on this Mac, not sent yet</Trans>
		) : outcome === "sent" || (isSending && isWaiting) ? (
			<Trans>Sent to the session</Trans>
		) : (
			<Trans>Saved for the session</Trans>
		);
	// Focused, either button would take a key the user meant for the page.
	const keepFocus = (event: { preventDefault: () => void }) =>
		event.preventDefault();

	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex max-h-[calc(100%-1.5rem)] flex-col items-center gap-2 px-3 text-[13px]">
			{hasChanges && isOpen && (
				<dl
					id={listId}
					className={cn(
						"pointer-events-auto grid min-h-0 max-w-full grid-cols-[auto_auto] gap-x-4 gap-y-1.5 overflow-y-auto rounded-2xl px-4 py-3",
						FLEET_GLASS_CLASSNAME,
					)}
				>
					{changes.map(({ key, json }) => (
						<div key={key} className="contents">
							<dt className="max-w-56 break-words text-muted-foreground">
								<bdi>{asPlainText(key)}</bdi>
							</dt>
							<dd className="max-w-80 break-words">
								{json === null ? (
									<span className="text-muted-foreground italic">
										<Trans context="saved value">Removed</Trans>
									</span>
								) : (
									<bdi>{asPlainText(json)}</bdi>
								)}
							</dd>
						</div>
					))}
				</dl>
			)}
			<div
				className={cn(
					"fade-in-0 slide-in-from-bottom-2 pointer-events-auto flex min-h-11 max-w-full shrink-0 animate-in items-center rounded-[22px] duration-200 motion-reduce:animate-none",
					FLEET_GLASS_CLASSNAME,
				)}
			>
				{hasChanges && (
					<button
						type="button"
						aria-expanded={isOpen}
						aria-controls={listId}
						className="flex min-w-0 cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 self-stretch rounded-l-[22px] py-1.5 pr-3 pl-4 text-left font-medium outline-none hover:bg-foreground/5 focus-visible:ring-1 focus-visible:ring-ring"
						onMouseDown={keepFocus}
						onClick={() => setIsOpen(!isOpen)}
					>
						{!error &&
							groups.map(({ answer, count, tone }) => (
								<span
									key={answer ?? "\n"}
									className="flex min-w-0 items-center gap-1.5 whitespace-nowrap tabular-nums"
								>
									<span
										className={cn(
											"size-2 shrink-0 rounded-full",
											tone ? DOTS[tone] : "bg-muted-foreground",
										)}
									/>
									{answer === null ? (
										<Plural value={count} one="# note" other="# notes" />
									) : (
										<span className="truncate">
											{(tone || count > 1) && `${count} `}
											<bdi>{asPlainText(answer)}</bdi>
										</span>
									)}
								</span>
							))}
						{!error && more > 0 && (
							<span className="text-muted-foreground">
								<Plural value={more} one="# more" other="# more" />
							</span>
						)}
						{error && <span className="text-destructive">{note}</span>}
					</button>
				)}
				<output
					className={cn(
						"flex items-center gap-2 font-medium",
						hasChanges ? "sr-only" : "px-4 py-1.5",
						error && "text-destructive",
					)}
				>
					{!error && !hasChanges && !isSlow && outcome !== "unsent" && (
						<CheckIcon className="size-4 shrink-0 text-green-500" />
					)}
					{note}
				</output>
				{hasChanges && (
					<button
						type="button"
						disabled={!isSettled}
						aria-label={t({ message: "Send to session" })}
						className={cn(
							"mr-1.5 flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-2.5 pl-4 bg-[#0078ff] bg-linear-to-b from-white/14 to-transparent font-semibold text-white outline-none hover:bg-[#1f88ff] focus-visible:ring-2 focus-visible:ring-ring",
							isPressed && "opacity-60",
						)}
						onMouseDown={keepFocus}
						onClick={(event) => {
							event.currentTarget.blur();
							onSend(changes);
						}}
					>
						<Trans>Send</Trans>
						{keys.text !== "Unassigned" && (
							<FleetKeys aria-hidden keys={keys.text} tone="onBlue" />
						)}
					</button>
				)}
			</div>
		</div>
	);
}
