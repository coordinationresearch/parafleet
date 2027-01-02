import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { clangArguments } from "../../../../scripts/build-fleet-dock";
import type { FleetDockModule } from "./fleet-dock";

// The module draws the app's own frames on the Dock tile of a plain program, which has no Dock icon. A second small module turns the
// main queue, which nothing here does, and copies what the tile's view draws.
const PROBE = `#import <AppKit/AppKit.h>
#include <node_api.h>
static napi_value Pump(napi_env env, napi_callback_info info) { CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.005, false); return NULL; }
static napi_value Shown(napi_env env, napi_callback_info info) {
  NSView *view = NSApplication.sharedApplication.dockTile.contentView;
  napi_value out; napi_get_null(env, &out);
  if (!view) return out;
  NSBitmapImageRep *rep = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:256 pixelsHigh:256 bitsPerSample:8 samplesPerPixel:4
    hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace bytesPerRow:1024 bitsPerPixel:32];
  rep = [rep bitmapImageRepByRetaggingWithColorSpace:NSColorSpace.sRGBColorSpace];
  rep.size = view.bounds.size;
  [view cacheDisplayInRect:view.bounds toBitmapImageRep:rep];
  napi_create_buffer_copy(env, 1024 * 256, rep.bitmapData, NULL, &out);
  return out;
}
static napi_value Init(napi_env env, napi_value exports) {
  [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited];
  napi_value call;
  napi_create_function(env, "pump", NAPI_AUTO_LENGTH, Pump, NULL, &call); napi_set_named_property(env, exports, "pump", call);
  napi_create_function(env, "shown", NAPI_AUTO_LENGTH, Shown, NULL, &call); napi_set_named_property(env, exports, "shown", call);
  return exports;
}
NAPI_MODULE(probe, Init)`;

test.skipIf(process.platform !== "darwin")(
	"draws a frame in the icon's shape, and a turn's pictures on their ticks",
	async () => {
		const folder = mkdtempSync(path.join(tmpdir(), "fleet-dock-"));
		const source = path.join(folder, "probe.m");
		const own = clangArguments(path.join(folder, "dock.node"));
		const probeArguments = own.map((part) =>
			part.endsWith("fleet_dock.m")
				? source
				: part.endsWith("dock.node")
					? path.join(folder, "probe.node")
					: part,
		);
		try {
			writeFileSync(source, PROBE);
			for (const built of [own, probeArguments]) {
				const { status, stderr } = spawnSync("xcrun", built);
				expect([status, String(stderr)]).toEqual([0, ""]);
			}
			const load = <T>(name: string) => {
				const loaded = { exports: {} as T };
				process.dlopen(loaded, path.join(folder, name));
				return loaded.exports;
			};
			const probe = load<{ pump(): void; shown(): Buffer | null }>(
				"probe.node",
			);
			const dock = load<FleetDockModule>("dock.node");
			const frames = path.resolve(
				import.meta.dirname,
				"../../../resources/fleet-dock",
			);
			const answers = new Map<number, string | null>();
			dock.onDrawn((number, failure) => {
				answers.set(number, failure);
			});
			let draws = 0;
			const draw = async (
				first: string,
				{ second = "", share = 0, fade = 0, tick = 0 } = {},
			) => {
				const number = ++draws;
				const file = (name: string) => path.join(frames, "day", name);
				const taken = dock.draw(
					number,
					path.join(frames, "mask.png"),
					file(first),
					second ? file(second) : null,
					share,
					fade,
					tick,
				);
				expect(taken).toBe(true);
				for (const end = Date.now() + 20_000; Date.now() < end; ) {
					probe.pump();
					await new Promise((done) => setImmediate(done));
					if (answers.has(number)) break;
				}
				return answers.get(number);
			};
			const shown = () => probe.shown() ?? Buffer.alloc(0);
			const at = (pixels: Buffer, x: number, y: number) =>
				pixels.subarray((y * 256 + x) * 4, (y * 256 + x) * 4 + 4);

			expect(await draw("1200.heic")).toBeNull();
			const noon = shown();
			// The margin and the corners are clear, and the middle isn't. The shape runs from 25 to 231 of 256.
			for (const [x, y] of [
				[0, 0],
				[12, 128],
				[243, 128],
				[27, 27],
				[228, 228],
			] as const)
				expect(at(noon, x, y)[3]).toBe(0);
			for (const [x, y] of [
				[128, 128],
				[30, 128],
				[128, 225],
			] as const)
				expect(at(noon, x, y)[3]).toBe(255);
			await draw("2200.heic");
			const night = shown();
			expect(night.equals(noon)).toBe(false);

			await draw("1200.heic", { second: "2200.heic", share: 0.5 });
			const half = shown();
			for (const [x, y] of [
				[60, 60],
				[190, 70],
				[70, 200],
			] as const)
				for (const c of [0, 1, 2]) {
					const middle =
						((at(noon, x, y)[c] ?? 0) + (at(night, x, y)[c] ?? 0)) / 2;
					expect(Math.abs((at(half, x, y)[c] ?? 0) - middle)).toBeLessThan(4);
				}

			// Early in a fade a turn starts on the older picture, and each tick shows the newest picture ready.
			await draw("1200.heic");
			await draw("2200.heic", { fade: 60 });
			expect(dock.turn(0)).toBe(1);
			expect(shown().equals(noon)).toBe(true);
			await draw("2200.heic", { tick: 2 });
			expect(dock.turn(1)).toBe(0);
			expect(shown().equals(noon)).toBe(true);
			expect(dock.turn(3)).toBe(2);
			expect(shown().equals(night)).toBe(true);
			await draw("1200.heic", { tick: 1 });
			expect(dock.turn(5)).toBe(2);
			expect(shown().equals(night)).toBe(true);
			dock.turn(-1);
			expect(shown().equals(noon)).toBe(true);

			expect(await draw("9999.heic")).toBe("9999.heic didn't read");
			expect(shown().equals(noon)).toBe(true);
			dock.clear();
			expect(probe.shown()).toBeNull();
			expect(dock.timeZone()).toContain("/");
		} finally {
			rmSync(folder, { recursive: true, force: true });
		}
	},
	60_000,
);
