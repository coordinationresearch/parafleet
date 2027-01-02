import { Trans } from "@lingui/react/macro";
import { Smartphone } from "lucide-react";

/** Over a message the user typed in Fleet's phone app, as the Driver's label is shown. */
export function PhoneLabel() {
	return (
		<span
			className="mr-0.5 inline-flex items-center gap-1 self-end font-medium font-sans text-muted-foreground text-xs"
			data-sent-from="phone"
		>
			<Smartphone aria-hidden className="size-3.5 shrink-0" />
			<Trans context="device">Phone</Trans>
		</span>
	);
}
