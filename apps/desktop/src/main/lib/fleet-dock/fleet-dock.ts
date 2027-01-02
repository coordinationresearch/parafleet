import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { app, systemPreferences } from "electron";
import { env } from "main/env.main";
import { getWorkspaceName } from "shared/env.shared";
import { artHour, type Place, placeOfZone, type SunTable } from "./clock";
import { DockDay, type Drawn } from "./dock-day";

// Fleet: starts the moving Dock icon (dock-day.ts) for the fleet build on macOS. Without its frames or its module the Dock keeps the
// still icon lib/dock-icon.ts set.

const MODULE_NAME = "paradev-fleet-dock.node";
const CHECK_MS = 60_000;

/** native/fleet-dock/fleet_dock.m */
export interface FleetDockModule {
	onDrawn(listener: (number: number, failure: string | null) => void): boolean;
	draw(
		number: number,
		mask: string,
		first: string,
		second: string | null,
		share: number,
		fade: number,
		tick: number,
	): boolean;
	turn(tick: number): number;
	clear(): boolean;
	watch(listener: ((inside: boolean) => void) | null): boolean;
	timeZone(): string;
}

/** What `brand/moving-icons/render.mjs` writes beside the frames. */
interface DaySet {
	clock: { sun: SunTable };
	day: { frames: { file: string }[] };
	mask: { file: string };
}

function framesFolder(): string {
	return app.isPackaged
		? path.join(process.resourcesPath, "app.asar.unpacked/resources/fleet-dock")
		: path.join(app.getAppPath(), "src/resources/fleet-dock");
}

function loadModule(): FleetDockModule | null {
	const modulePath = app.isPackaged
		? path.join(process.resourcesPath, "resources/bin", MODULE_NAME)
		: path.join(app.getAppPath(), "dist/resources/bin", MODULE_NAME);
	if (!existsSync(modulePath)) return null;
	const nativeModule = { exports: {} as FleetDockModule };
	process.dlopen(nativeModule, modulePath);
	return nativeModule.exports;
}

/** The frame for now, by the sun where the Mac's time zone is. */
function frameNow(native: FleetDockModule, sun: SunTable, count: number) {
	let zone = "";
	let place: Place | null = null;
	return () => {
		const now = new Date();
		const named = native.timeZone();
		if (!place || named !== zone) {
			zone = named;
			place = placeOfZone(named, -now.getTimezoneOffset());
		}
		return (
			Math.round((artHour(now.getTime(), place, sun) / 24) * count) % count
		);
	};
}

function start(native: FleetDockModule, folder: string): DockDay {
	const set = JSON.parse(
		readFileSync(path.join(folder, "day.json"), "utf8"),
	) as DaySet;
	const files = set.day.frames.map(({ file }) =>
		path.join(folder, "day", file),
	);
	const mask = path.join(folder, set.mask.file);
	const fileOf = (frame: number) => files[frame] ?? "";
	const waiting = new Map<number, Drawn>();
	let draws = 0;
	native.onDrawn((number, failure) => {
		const done = waiting.get(number);
		waiting.delete(number);
		done?.(failure);
	});
	return new DockDay({
		count: files.length,
		frame: frameNow(native, set.clock.sun, files.length),
		draw: ({ frame, next, share }, fade, tick, done) => {
			const number = ++draws;
			const second = next === null ? null : fileOf(next);
			if (!native.draw(number, mask, fileOf(frame), second, share, fade, tick))
				return false;
			waiting.set(number, done);
			return true;
		},
		turn: (tick) => native.turn(tick),
		still: () => native.clear(),
		watch: (changed) => native.watch(changed),
		unwatch: () => native.watch(null),
		// Read without asking for it.
		accessibility: () => systemPreferences.isTrustedAccessibilityClient(false),
		reduceMotion: () =>
			systemPreferences.getAnimationSettings().prefersReducedMotion,
		now: () => performance.now(),
		every: (ms, tick) => {
			const timer = setInterval(tick, ms);
			return () => clearInterval(timer);
		},
		after: (ms, run) => {
			const timer = setTimeout(run, ms);
			return () => clearTimeout(timer);
		},
		warn: (failure) =>
			console.warn("[fleet-dock] A picture didn't draw:", failure),
	});
}

export function startFleetDock(): void {
	if (process.platform !== "darwin") return;
	if (env.NODE_ENV !== "production" || getWorkspaceName() !== "fleet") return;
	try {
		const folder = framesFolder();
		const native = existsSync(path.join(folder, "day.json"))
			? loadModule()
			: null;
		if (!native) {
			console.warn("[fleet-dock] No frames or module, so the icon stays still");
			return;
		}
		const day = start(native, folder);
		for (const [name, hidden] of [
			["NSWorkspaceScreensDidSleepNotification", true],
			["NSWorkspaceScreensDidWakeNotification", false],
		] as const)
			systemPreferences.subscribeWorkspaceNotification(name, () =>
				day.hide("display", hidden),
			);
		for (const [name, hidden] of [
			["com.apple.screenIsLocked", true],
			["com.apple.screenIsUnlocked", false],
		] as const)
			systemPreferences.subscribeNotification(name, () =>
				day.hide("lock", hidden),
			);
		app.on("did-become-active", () => {
			day.seen();
			day.update();
		});
		// macOS sends this for a click on the Dock icon, and other code here emits it with no event.
		app.on("activate", (event?: Electron.Event) => {
			if (event) day.click();
		});
		setInterval(() => day.update(), CHECK_MS).unref();
		day.update();
	} catch (error) {
		console.warn("[fleet-dock] The icon stays still:", error);
	}
}
