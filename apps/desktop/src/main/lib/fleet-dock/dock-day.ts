import { DayReplay, LAST_TICK, turned } from "./day-replay";

// Fleet: the moving Dock icon. At rest it shows the picture for now, one for each five minutes of the artwork's day. When the pointer
// comes to it, or a click, it plays the whole day once and ends where it was.

/** A new five minutes fades in over this long. */
export const FADE_SECONDS = 0.6;
/** A failed draw is tried again after 5 seconds, then 30, then every five minutes. */
export const RETRY_MS = [5_000, 30_000, 300_000] as const;
/** The third failure in a row, or any before the first picture, gives the Dock the still icon until a draw works. */
const MISSES_DOWN = 3;
/** How many ticks ahead of the clock a turn's pictures are drawn. */
const AHEAD = 4;

export type Drawn = (failure: string | null) => void;
/** A frame, or that share of the way to the next, so a slow part of a turn moves smoothly. */
export interface Picture {
	frame: number;
	next: number | null;
	share: number;
}

export interface DockDayDeps {
	/** Frames in the day. */
	count: number;
	/** The frame for now. */
	frame(): number;
	/** With a tick, prepares the picture for that tick alone. Otherwise shows it as soon as it's read. */
	draw(picture: Picture, fade: number, tick: number, done: Drawn): boolean;
	/** The native module's turn(): 0 starts one, and a negative tick puts the first picture back. */
	turn(tick: number): number;
	/** Gives the Dock the still icon. */
	still(): void;
	/** Starts telling when the pointer comes to the Dock icon and leaves it. False without Accessibility. */
	watch(changed: (inside: boolean) => void): boolean;
	unwatch(): void;
	accessibility(): boolean;
	reduceMotion(): boolean;
	now(): number;
	every(ms: number, tick: () => void): () => void;
	after(ms: number, run: () => void): () => void;
	warn(failure: string): void;
}

/** The picture for a tick of a turn. One that moves more than a frame shows the nearest, since two mixed would look doubled. */
export function turnPicture(
	from: number,
	tick: number,
	count: number,
): Picture {
	const moved = count * turned(tick);
	const step = moved - count * turned(tick - 1);
	const low = step >= 1 ? Math.round(moved) : Math.floor(moved);
	const share = step >= 1 ? 0 : moved - low;
	return {
		frame: (from + low) % count,
		next: share > 0 ? (from + low + 1) % count : null,
		share,
	};
}

export class DockDay {
	private readonly replay: DayReplay;
	/** Draws one picture at a time. */
	private painting = false;
	private due = false;
	private shown: number | null = null;
	/** The frame a fade came from. */
	private previous: number | null = null;
	private turn: { tick: number; next: number } | null = null;
	private misses = 0;
	private retry: (() => void) | null = null;
	/** Why nothing would be seen. */
	private readonly unseen = new Set<"display" | "lock">();
	/** Set when a picture of a turn fails: the icon stays live and doesn't turn again this launch. */
	private turnsOff = false;
	private watching = false;
	/** Counts watches, so an entry queued before an unwatch never reaches a later one. */
	private watches = 0;

	constructor(private readonly deps: DockDayDeps) {
		this.replay = new DayReplay({
			now: deps.now,
			every: deps.every,
			draw: (tick) => {
				if (tick !== LAST_TICK && deps.reduceMotion()) {
					this.stopTurns();
					return 0;
				}
				return this.play(tick);
			},
		});
	}

	/** Each minute, and when something the icon follows changed. */
	update() {
		this.look(false);
		this.follow();
	}

	/** The display went to sleep or the screen locked, or came back. */
	hide(why: "display" | "lock", hidden: boolean) {
		if (hidden) {
			this.unseen.add(why);
			this.follow();
		} else if (this.unseen.delete(why)) this.back();
	}

	/** Someone is at the Mac, whatever notice of it was missed. */
	seen() {
		if (!this.unseen.size) return;
		this.unseen.clear();
		this.back();
	}

	/** A click on the Dock icon, which needs no permission. */
	click() {
		if (this.turns && !this.deps.reduceMotion()) this.replay.click();
	}

	private back() {
		if (this.unseen.size) return;
		this.look(true);
		this.follow();
	}

	private get turns() {
		return !this.turnsOff && this.shown !== null && !this.unseen.size;
	}

	private follow() {
		if (!this.turns || this.deps.reduceMotion() || !this.deps.accessibility()) {
			// A turn a click started goes on without Accessibility.
			if (!this.turns || this.deps.reduceMotion() || this.watching)
				this.stopTurns();
			return;
		}
		if (this.watching) return;
		const watch = ++this.watches;
		this.watching = this.deps.watch((inside) => {
			if (!this.watching || watch !== this.watches) return;
			if (this.deps.reduceMotion()) this.stopTurns();
			else this.replay.pointer(inside);
		});
	}

	private stopTurns() {
		if (this.watching) {
			this.watching = false;
			this.deps.unwatch();
		}
		this.replay.end();
	}

	/** Has the picture for now drawn when it isn't the one shown. */
	private look(again: boolean) {
		if (this.unseen.size) return;
		if (again) {
			this.misses = 0;
			this.retry?.();
			this.retry = null;
		}
		if (this.retry || (!again && this.shown === this.deps.frame())) return;
		this.due = true;
		this.pump();
	}

	private play(tick: number): number {
		let up = 0;
		if (tick === LAST_TICK) this.finish();
		else if (tick === 0) this.turn = { tick, next: 0 };
		else if (this.turn) {
			this.turn.tick = tick;
			if (this.turn.next) up = this.deps.turn(tick);
		}
		this.pump();
		return up;
	}

	private finish() {
		if (this.turn?.next) {
			this.deps.turn(-1);
			if (this.shown !== this.deps.frame()) this.due = true;
		}
		this.turn = null;
	}

	private pump() {
		if (this.painting || this.unseen.size) return;
		if (this.turn && this.shown !== null) this.drawTurn(this.turn, this.shown);
		else if (this.due && !this.retry) this.drawNow();
	}

	private paint(picture: Picture, fade: number, tick: number, drawn: Drawn) {
		this.painting = true;
		const done: Drawn = (failure) => {
			this.painting = false;
			drawn(failure);
			this.pump();
		};
		if (!this.deps.draw(picture, fade, tick, done))
			queueMicrotask(() => done("the module took no such draw"));
	}

	private drawNow() {
		const frame = this.deps.frame();
		// A picture put up again, as after a wake, has nothing to fade from.
		const fade = this.shown !== null && this.shown !== frame ? FADE_SECONDS : 0;
		this.due = false;
		this.paint({ frame, next: null, share: 0 }, fade, 0, (failure) => {
			if (failure !== null) {
				this.missed(failure);
				return;
			}
			this.misses = 0;
			this.previous = fade ? this.shown : null;
			this.shown = frame;
			this.follow();
		});
	}

	private missed(failure: string) {
		this.misses++;
		if (this.misses === 1) this.deps.warn(failure);
		if (this.misses >= MISSES_DOWN || this.shown === null) {
			this.shown = this.previous = null;
			this.deps.still();
			this.follow();
		}
		this.retry?.();
		const wait = RETRY_MS[Math.min(this.misses, RETRY_MS.length) - 1];
		this.retry = this.deps.after(wait ?? RETRY_MS[2], () => {
			this.retry = null;
			this.due = true;
			this.pump();
		});
	}

	private drawTurn(turn: { tick: number; next: number }, rest: number) {
		let from = rest;
		if (!turn.next) {
			// The tile knows how far a fade got. When it kept the older picture, the turn runs from that one and fades forward after.
			if (this.deps.turn(0) && this.previous !== null)
				this.shown = from = this.previous;
			this.previous = null;
		}
		// The tick due first, since the clock waits for it.
		const tick = Math.max(turn.tick, turn.next, 1);
		if (tick >= LAST_TICK || tick > turn.tick + AHEAD) return;
		turn.next = tick + 1;
		this.paint(turnPicture(from, tick, this.deps.count), 0, tick, (failure) => {
			if (failure === null || this.turn !== turn) return;
			this.turnsOff = true;
			this.deps.warn(failure);
			this.stopTurns();
		});
	}
}
