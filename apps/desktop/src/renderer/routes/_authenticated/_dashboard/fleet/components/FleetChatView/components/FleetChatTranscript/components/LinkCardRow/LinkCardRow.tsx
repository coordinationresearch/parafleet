import { useLinkCard } from "../../providers/LinkCardsProvider";
import { LinkCard } from "../LinkCard";

/** The row of a chat's history where another session came up. */
export function LinkCardRow({ id }: { id: string }) {
	const card = useLinkCard(id);
	if (!card) return null;
	const lines = card.lines.filter((line) => !line.isInChat);
	return lines.length > 0 ? <LinkCard card={{ ...card, lines }} /> : null;
}
