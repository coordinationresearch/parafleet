import { describe, expect, test } from "bun:test";
import { cardDocument } from "./cardDocument";

const theme = { scheme: "dark", text: "rgb(1, 2, 3)", font: "Inter" } as const;

describe("cardDocument", () => {
	test("keeps the preview's network policy, and takes the chat's scheme and color", () => {
		const page = cardDocument('<div class="card">Live</div>', theme);
		expect(page).toContain("default-src 'none'");
		expect(page).toContain("color-scheme:dark");
		expect(page).toContain("--text:rgb(1, 2, 3)");
		expect(page.indexOf("Content-Security-Policy")).toBeLessThan(
			page.indexOf('<div class="card">'),
		);
	});

	test("a theme value can't close the style tag", () => {
		const page = cardDocument("x", {
			...theme,
			font: "Inter;}</style><script>1</script>",
		});
		expect(page).not.toContain("<script>1</script>");
	});
});
