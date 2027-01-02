/**
 * ParaFleet, a named build installed beside the official app. Build it with
 * SUPERSET_WORKSPACE_NAME=fleet, which gives it a separate profile, data folder,
 * host id and sign-in link (src/main/lib/named-install).
 */
import { join } from "node:path";
import {
	ACCEPTED_PROTOCOL_SCHEMES,
	PROTOCOL_SCHEMES,
} from "@superset/shared/constants";
import type { Configuration } from "electron-builder";
import baseConfig from "./electron-builder";
import { localizeMacDisplayName } from "./scripts/localize-display-name";
import { renameMacHelpers } from "./scripts/rename-mac-helpers";

// Fleet: the bundle keeps its file name, so installs and upkeep find it; Finder, the Dock and the menu show ParaFleet.
// A password manager's prompt shows CFBundleName as it stands in Info.plist, so that says ParaFleet too. CFBundleDisplayName has to
// match the file name, or Finder ignores the localized name.
const productName = "Paradev Fleet";
const displayName = "ParaFleet";

const config: Configuration = {
	...baseConfig,
	appId: process.env.FLEET_APP_ID ?? "com.example.paradev-fleet",
	productName,
	afterPack: async (context) => {
		await localizeMacDisplayName(displayName, productName)(context);
		if (context.electronPlatformName !== "darwin") return;
		renameMacHelpers(
			join(context.appOutDir, `${productName}.app`, "Contents", "Frameworks"),
			productName,
			displayName,
		);
	},
	publish: null,
	// It takes the official app's links too (TAKES_OFFICIAL_LINKS in src/shared/constants.ts).
	protocols: {
		name: productName,
		schemes: [`${PROTOCOL_SCHEMES.PROD}-fleet`, ...ACCEPTED_PROTOCOL_SCHEMES],
	},
	mac: {
		...baseConfig.mac,
		target: "dir",
		// Round white braces about an orange ring, in glass over a shoreline, so the two apps differ in the Dock.
		icon: "src/resources/build/icons/icon-fleet.icns",
		identity: "-",
		hardenedRuntime: false,
		notarize: false,
		extendInfo: {
			...(baseConfig.mac?.extendInfo as Record<string, unknown>),
			CFBundleName: displayName,
			CFBundleExecutable: productName,
			CFBundleDisplayName: productName,
		},
	},
};

export default config;
