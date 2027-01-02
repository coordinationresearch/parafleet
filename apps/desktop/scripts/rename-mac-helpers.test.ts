import { expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renameMacHelpers } from "./rename-mac-helpers";

test("renames each helper's app, executable and Info.plist names", () => {
	const dir = mkdtempSync(join(tmpdir(), "rename-mac-helpers-"));
	for (const kind of ["", " (GPU)"]) {
		const contents = join(dir, `Paradev Fleet Helper${kind}.app`, "Contents");
		mkdirSync(join(contents, "MacOS"), { recursive: true });
		writeFileSync(join(contents, "MacOS", `Paradev Fleet Helper${kind}`), "");
		writeFileSync(
			join(contents, "Info.plist"),
			`<key>CFBundleExecutable</key><string>Paradev Fleet Helper${kind}</string>`,
		);
	}

	renameMacHelpers(dir, "Paradev Fleet", "ParaFleet");

	for (const kind of ["", " (GPU)"]) {
		const name = `ParaFleet Helper${kind}`;
		const contents = join(dir, `${name}.app`, "Contents");
		expect(existsSync(join(contents, "MacOS", name))).toBe(true);
		expect(readFileSync(join(contents, "Info.plist"), "utf8")).toContain(
			`<string>${name}</string>`,
		);
	}
});

test("fails the build when there is no helper to rename", () => {
	const dir = mkdtempSync(join(tmpdir(), "rename-mac-helpers-"));
	expect(() => renameMacHelpers(dir, "Paradev Fleet", "ParaFleet")).toThrow();
});
