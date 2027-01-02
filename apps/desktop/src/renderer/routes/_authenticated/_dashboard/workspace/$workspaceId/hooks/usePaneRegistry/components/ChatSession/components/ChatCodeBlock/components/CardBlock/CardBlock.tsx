import { useLingui } from "@lingui/react/macro";
import {
	InlineCard,
	InlineCardPlaceholder,
} from "@superset/chat-ui/InlineCard";
import { htmlPreviewUrl } from "@superset/shared/html-preview";
import { useIsCodeFenceIncomplete } from "streamdown";

/** Fleet: a `card` fence, once it has closed. */
export function CardBlock({ text }: { text: string }) {
	const { t } = useLingui();
	if (useIsCodeFenceIncomplete()) return <InlineCardPlaceholder />;
	return (
		<InlineCard
			html={text}
			title={t({ message: "HTML preview" })}
			toUrl={htmlPreviewUrl}
		/>
	);
}
