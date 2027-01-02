import { describe, expect, test } from "bun:test";
import { stripIcon } from "./stripIcon";

describe("stripIcon", () => {
	test("has the name's own emoji, not its mark or stage", () => {
		expect(stripIcon("🚨 ✋ 🎄 Holiday cards ⏳ 8h", null)).toEqual({
			emoji: "🎄",
			stage: "quick",
			priority: "urgent",
			title: "Holiday cards",
			label: "Holiday cards, Quick, Urgent",
		});
	});

	test("its folder's stage wins over the one in its name", () => {
		const icon = stripIcon("⭐ 🏃 🧭 Invoices move 🟢 8m", "review");
		expect(icon.stage).toBe("review");
		expect(icon.label).toBe("Invoices move, Review, Important");
	});

	test("takes only the first of two emoji, whole", () => {
		expect(stripIcon("📣🧭 Reach out", "grill").emoji).toBe("📣");
		expect(stripIcon("👩‍🚀 Launch", "grill").emoji).toBe("👩‍🚀");
	});

	test("without an emoji there is none, and the name is whole", () => {
		const icon = stripIcon("Fix the login", "running");
		expect(icon.emoji).toBeUndefined();
		expect(icon.label).toBe("Fix the login, Running");
	});

	test("a name that is only an emoji is still said", () => {
		expect(stripIcon("🎨", null).label).toBe("🎨");
	});
});
