const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
// Escaped marks and inline code first, so they stay as written.
const CODE_OR_BOLD = /\\.|(`+)(?!`)[\s\S]*?[^`]\1(?!`)|\*\*([^*\n]+)\*\*/g;
const WORD = /[\p{L}\p{N}_/\\]/u;

function closeInLine(line: string): string {
	return line.replace(
		CODE_OR_BOLD,
		(
			whole: string,
			_ticks: string | undefined,
			bold: string | undefined,
			at: number,
		) => {
			if (bold === undefined) return whole;
			const words = bold.trimEnd();
			if (words === bold || /^\s/.test(bold)) return whole;
			const before = line[at - 1];
			const after = line[at + whole.length];
			// "**options, and **kwargs" and "src/** and **/x" are code, not bold.
			if (before !== undefined && WORD.test(before)) return whole;
			if (after !== undefined && WORD.test(after)) return whole;
			const gap = after === undefined || /[\s.,;:!?)\]]/.test(after) ? "" : " ";
			return `**${words}**${gap}`;
		},
	);
}

/**
 * Fleet: CommonMark doesn't close bold after a space, so an agent's
 * "**Both are live. **" shows its asterisks. The space moves outside.
 */
export function closeSpacedBold(markdown: string): string {
	if (!/[ \t]\*\*/.test(markdown)) return markdown;
	let fence: string | null = null;
	return markdown
		.split("\n")
		.map((line) => {
			const match = FENCE.exec(line);
			const marker = match?.[1];
			if (fence !== null) {
				if (marker?.startsWith(fence) && match?.[2]?.trim() === "")
					fence = null;
				return line;
			}
			if (marker && !(marker[0] === "`" && match?.[2]?.includes("`"))) {
				fence = marker;
				return line;
			}
			return closeInLine(line);
		})
		.join("\n");
}
