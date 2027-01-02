import { describe, expect, test } from "bun:test";
import { LAST_TICK, TICK_MS, turned } from "./day-replay";
import {
	DockDay,
	type DockDayDeps,
	type Drawn,
	FADE_SECONDS,
	RETRY_MS,
	turnPicture,
} from "./dock-day";

const S = 2800;

/** A Mac in the test's hands: its clock, its timers, and a tile that answers when told. */
function fakeMac(options: Partial<DockDayDeps> = {}) {
	const mac = {
		now: 0,
		frame: 144,
		tick: null as (() => void) | null,
		turns: 0,
		rests: [] as { frame: number; fade: number }[],
		moves: [] as { frame: number; tick: number }[],
		ready: [] as number[],
		up: 0,
		ups: [] as number[],
		onRest: true,
		stills: 0,
		held: false,
		failRest: false,
		failMove: false,
		waiting: [] as (() => void)[],
		retries: [] as { ms: number; run: () => void }[],
		pointer: null as ((inside: boolean) => void) | null,
		watches: 0,
		accessibility: true,
		reduceMotion: false,
		earlier: false,
		warnings: [] as string[],
	};
	const day = new DockDay({
		count: 288,
		frame: () => mac.frame,
		draw: ({ frame }, fade, tick, done: Drawn) => {
			if (tick) mac.moves.push({ frame, tick });
			else mac.rests.push({ frame, fade });
			const say = () => {
				const failed = tick ? mac.failMove : mac.failRest;
				if (tick && !failed) mac.ready.push(tick);
				done(failed ? "1200.heic didn't read" : null);
			};
			if (mac.held) mac.waiting.push(say);
			else say();
			return true;
		},
		turn: (tick) => {
			if (tick === 0) {
				mac.ready = [];
				mac.up = 0;
				mac.onRest = false;
				return mac.earlier ? 1 : 0;
			}
			if (tick < 0) {
				mac.onRest = true;
				return 0;
			}
			mac.up = Math.max(mac.up, ...mac.ready.filter((ready) => ready <= tick));
			if (mac.up && mac.up !== mac.ups.at(-1)) mac.ups.push(mac.up);
			return mac.up;
		},
		still: () => {
			mac.stills++;
		},
		watch: (changed) => {
			mac.pointer = changed;
			mac.watches++;
			return true;
		},
		unwatch: () => {
			mac.pointer = null;
		},
		accessibility: () => mac.accessibility,
		reduceMotion: () => mac.reduceMotion,
		now: () => mac.now,
		every: (_ms, tick) => {
			mac.tick = tick;
			mac.turns++;
			return () => {
				mac.tick = null;
			};
		},
		after: (ms, run) => {
			const timer = { ms, run };
			mac.retries.push(timer);
			return () => {
				mac.retries = mac.retries.filter((kept) => kept !== timer);
			};
		},
		warn: (failure) => {
			mac.warnings.push(failure);
		},
		...options,
	});
	const advance = (ms: number) => {
		for (let left = ms; left > 0; left -= TICK_MS) {
			mac.now += Math.min(left, TICK_MS);
			mac.tick?.();
		}
	};
	const playing = () => mac.tick !== null;
	return { mac, day, advance, playing };
}

describe("one turn of the day", () => {
	test("starts and ends still, only runs forward, and mixes two frames only where it's slow", () => {
		expect([turned(0), turned(LAST_TICK)]).toEqual([0, 1]);
		for (let tick = 1; tick <= LAST_TICK; tick++) {
			const step = turned(tick) - turned(tick - 1);
			expect(step).toBeGreaterThan(0);
			expect(step * 288).toBeLessThan(3.7);
			const { next, share } = turnPicture(280, tick, 288);
			if (step * 288 >= 1) expect([next, share]).toEqual([null, 0]);
		}
		expect(turnPicture(280, LAST_TICK, 288).frame).toBe(280);
	});

	test("plays once a visit, always to its end, and ends on the picture it left", () => {
		const { mac, day, advance, playing } = fakeMac();
		day.update();
		expect(mac.rests).toEqual([{ frame: 144, fade: 0 }]);
		mac.pointer?.(true);
		advance(300);
		mac.pointer?.(false);
		mac.pointer?.(true);
		day.click();
		advance(S - 400);
		expect([playing(), mac.turns]).toEqual([true, 1]);
		advance(200);
		expect([playing(), mac.onRest, mac.turns]).toEqual([false, true, 1]);
		advance(S);
		day.click();
		expect(mac.turns).toBe(1);
		mac.pointer?.(false);
		mac.pointer?.(true);
		expect(mac.turns).toBe(2);
	});

	test("waits for its pictures on a busy Mac, and never moves on more than 3 ticks at once", () => {
		for (const draw of [3, 25, 60, 300]) {
			const { mac, day, advance, playing } = fakeMac();
			day.update();
			mac.held = true;
			mac.pointer?.(true);
			let next = 500;
			while (playing() && mac.now < 120_000) {
				advance(TICK_MS);
				while (next <= mac.now && mac.waiting.length) {
					mac.waiting.shift()?.();
					next += draw;
				}
			}
			const steps = mac.ups.map((up, i) => up - (mac.ups[i - 1] ?? 0));
			expect(Math.max(...steps)).toBeLessThanOrEqual(3);
			expect(mac.ups.at(-1)).toBeGreaterThanOrEqual(164);
		}
	});

	test("gives up after 2 seconds without a picture", () => {
		const { mac, day, advance, playing } = fakeMac();
		day.update();
		mac.held = true;
		mac.pointer?.(true);
		advance(1900);
		expect(playing()).toBe(true);
		advance(200);
		expect([playing(), mac.onRest]).toEqual([false, true]);
	});

	test("lets five minutes that pass during it fade in after", () => {
		const { mac, day, advance } = fakeMac();
		day.update();
		mac.pointer?.(true);
		advance(1000);
		mac.frame = 145;
		day.update();
		expect(mac.rests.length).toBe(1);
		advance(S);
		expect(mac.rests.at(-1)).toEqual({ frame: 145, fade: FADE_SECONDS });
	});

	test("from the middle of a fade runs from the picture on screen", () => {
		const { mac, day } = fakeMac();
		day.update();
		mac.frame = 145;
		day.update();
		mac.earlier = true;
		mac.pointer?.(true);
		expect(mac.moves[0]).toEqual({ frame: 144, tick: 1 });
	});
});

describe("when it plays", () => {
	test("a click plays it without Accessibility, and a later grant starts the watch", () => {
		const { mac, day, advance, playing } = fakeMac();
		mac.accessibility = false;
		day.update();
		day.click();
		advance(300);
		day.update();
		expect([playing(), mac.watches]).toEqual([true, 0]);
		mac.accessibility = true;
		day.update();
		expect(mac.watches).toBe(1);
	});

	test("Reduce Motion, sleep and the lock end it at once and hold it off", () => {
		for (const [off, on] of [
			["reduce", "normal"],
			["sleep", "wake"],
		]) {
			const { mac, day, advance, playing } = fakeMac();
			day.update();
			mac.pointer?.(true);
			advance(300);
			if (off === "reduce") mac.reduceMotion = true;
			else day.hide("display", true);
			advance(40);
			day.click();
			expect([playing(), mac.onRest, mac.pointer]).toEqual([false, true, null]);
			if (on === "normal") mac.reduceMotion = false;
			else day.hide("display", false);
			day.update();
			day.click();
			expect([playing(), mac.watches]).toEqual([true, 2]);
		}
	});

	test("an entry told by an old watch plays nothing", () => {
		const { mac, day, playing } = fakeMac();
		day.update();
		const old = mac.pointer;
		mac.reduceMotion = true;
		day.update();
		mac.reduceMotion = false;
		day.update();
		old?.(true);
		expect(playing()).toBe(false);
		mac.pointer?.(true);
		expect(playing()).toBe(true);
	});
});

describe("a picture that doesn't draw", () => {
	test("in a turn ends it and stops turns for the launch", () => {
		const { mac, day, advance, playing } = fakeMac();
		day.update();
		mac.failMove = true;
		mac.pointer?.(true);
		advance(50);
		day.update();
		day.click();
		expect([playing(), mac.onRest, mac.pointer, mac.stills]).toEqual([
			false,
			true,
			null,
			0,
		]);
	});

	test("at rest is tried again, and the still icon stands in from the third", () => {
		const { mac, day } = fakeMac();
		day.update();
		mac.failRest = true;
		mac.frame = 145;
		day.update();
		expect([mac.stills, mac.retries[0]?.ms]).toEqual([0, RETRY_MS[0]]);
		for (const wait of [RETRY_MS[1], RETRY_MS[2], RETRY_MS[2]]) {
			mac.retries.shift()?.run();
			expect(mac.retries[0]?.ms).toBe(wait);
		}
		expect(mac.stills).toBeGreaterThan(0);
		expect(mac.warnings.length).toBe(1);
		mac.failRest = false;
		mac.retries.shift()?.run();
		expect(mac.rests.at(-1)).toEqual({ frame: 145, fade: 0 });
		expect(mac.pointer).not.toBeNull();
	});

	test("before the first one shows the still icon at once", () => {
		const { mac, day } = fakeMac();
		mac.failRest = true;
		day.update();
		expect([mac.stills, mac.pointer]).toEqual([1, null]);
	});
});

test("nothing draws while the screen is asleep or locked, and the picture for now comes back", () => {
	const { mac, day } = fakeMac();
	day.update();
	day.hide("display", true);
	day.hide("lock", true);
	mac.frame = 150;
	day.update();
	day.hide("display", false);
	expect(mac.rests.length).toBe(1);
	day.seen();
	expect(mac.rests.at(-1)?.frame).toBe(150);
});
