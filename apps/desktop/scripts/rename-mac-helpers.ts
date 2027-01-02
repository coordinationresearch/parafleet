import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Electron starts "<CFBundleName> Helper*.app" and aborts at launch when it is
 * missing, but electron-builder names the helpers after the bundle's file name.
 */
export function renameMacHelpers(
	frameworksDir: string,
	from: string,
	to: string,
): void {
	const helpers = readdirSync(frameworksDir).filter(
		(entry) => entry.startsWith(`${from} Helper`) && entry.endsWith(".app"),
	);
	if (helpers.length === 0) {
		throw new Error(`No "${from} Helper" app in ${frameworksDir}`);
	}
	for (const helper of helpers) {
		const executable = helper.slice(0, -".app".length);
		const renamed = to + executable.slice(from.length);
		const contents = join(frameworksDir, helper, "Contents");
		const plist = join(contents, "Info.plist");
		writeFileSync(
			plist,
			readFileSync(plist, "utf8").replaceAll(
				`<string>${executable}</string>`,
				`<string>${renamed}</string>`,
			),
		);
		renameSync(
			join(contents, "MacOS", executable),
			join(contents, "MacOS", renamed),
		);
		renameSync(
			join(frameworksDir, helper),
			join(frameworksDir, `${renamed}.app`),
		);
	}
}
