import { describe, expect, test } from "bun:test";
import { closeSpacedBold } from "./closeSpacedBold";

describe("closeSpacedBold", () => {
	test("closes bold an agent ended with a space", () => {
		expect(
			closeSpacedBold(
				"**Both are live, and nothing else is in progress here. **",
			),
		).toBe("**Both are live, and nothing else is in progress here.**");
		expect(closeSpacedBold("- **Phone: ** installed")).toBe(
			"- **Phone:** installed",
		);
		expect(closeSpacedBold("**Live **(both)")).toBe("**Live** (both)");
	});

	test("leaves bold that already closes, and the words between two", () => {
		const text = "**a** b **c** and **d**";
		expect(closeSpacedBold(text)).toBe(text);
	});

	test("leaves marks that aren't bold", () => {
		for (const text of [
			"passed as **options, and **kwargs",
			"2 ** 3 ** 4",
			"src/** and **/x",
			"`**a **` stays",
			"A \\` and `**a **` stays",
			"```\n**a **\n```",
		])
			expect(closeSpacedBold(text)).toBe(text);
	});
});
