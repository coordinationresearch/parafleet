import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

// Fleet: builds the moving Dock icon's native module (native/fleet-dock).
const TARGET_PLATFORM = process.env.TARGET_PLATFORM ?? process.platform;
const TARGET_ARCH = process.env.TARGET_ARCH ?? process.arch;
const desktopDir = resolve(import.meta.dirname, "..");

export function clangArguments(outfile: string): string[] {
	const frameworks = [
		"AppKit",
		"ApplicationServices",
		"ImageIO",
		"QuartzCore",
	].flatMap((name) => ["-framework", name]);
	return [
		"clang",
		"-O2",
		"-fobjc-arc",
		"-bundle",
		// Electron provides the Node-API symbols when it loads the module.
		"-undefined",
		"dynamic_lookup",
		"-target",
		`${TARGET_ARCH === "x64" ? "x86_64" : "arm64"}-apple-macos12.0`,
		"-DNODE_GYP_MODULE_NAME=fleet_dock",
		"-I",
		resolve(desktopDir, "node_modules/node-api-headers/include"),
		...frameworks,
		resolve(desktopDir, "native/fleet-dock/fleet_dock.m"),
		"-o",
		outfile,
	];
}

if (import.meta.main) {
	const outfile = resolve(
		desktopDir,
		"dist/resources/bin/paradev-fleet-dock.node",
	);
	if (TARGET_PLATFORM !== "darwin") {
		console.log("[fleet-dock] skipped: macOS only");
	} else {
		mkdirSync(dirname(outfile), { recursive: true });
		const result = spawnSync("xcrun", clangArguments(outfile), {
			stdio: "inherit",
		});
		if (result.status !== 0)
			throw new Error(
				`[fleet-dock] ${result.error?.message ?? `clang exited with ${result.status}`}`,
			);
		console.log(`[fleet-dock] built ${outfile}`);
	}
}
