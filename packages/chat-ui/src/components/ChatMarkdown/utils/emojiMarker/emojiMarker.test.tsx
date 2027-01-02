import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { withEmojiMarker } from "./emojiMarker";

const SLOT = /<span class="inline-block[^"]*">([^<]*) <\/span>/;
const drawn = (row: Parameters<typeof withEmojiMarker>[0]) =>
	renderToStaticMarkup(withEmojiMarker(row)).replace(SLOT, "[$1]");

test("gives the emoji a row starts with a slot of its own", () => {
	expect(drawn("🔑 Renew the key")).toBe("[🔑]Renew the key");
	expect(drawn(["\n", <strong key="a">⚠️ Careful</strong>, " with this"])).toBe(
		"\n<strong>[⚠️]Careful</strong> with this",
	);
	expect(drawn("🇺🇸 Flag")).toBe("[🇺🇸]Flag");
	expect(drawn("👩‍💻 Builder")).toBe("[👩‍💻]Builder");
	expect(drawn("1️⃣ One")).toBe("[1️⃣]One");
});

test("leaves every other row its dot", () => {
	for (const words of ["3 left", "™ mark", "# tag", "Plain 🔑", ""])
		expect(withEmojiMarker(words)).toBeNull();
	expect(withEmojiMarker([<code key="a">a</code>, " 🔑"])).toBeNull();
});
