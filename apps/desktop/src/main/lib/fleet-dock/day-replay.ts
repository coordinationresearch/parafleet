// Fleet: one full day forward from the picture on the Dock. The clock chooses a tick, so a slow draw skips the ticks it missed, and
// waits when the picture on screen falls STEP ticks behind it, so a busy Mac plays the turn slower and never jumps.
export const TICK_MS = 1000 / 60;
/** 2.8 seconds. */
export const LAST_TICK = 168;
export const STEP = 3;
/** How long a turn waits for a picture before it ends. */
export const PATIENCE_MS = 2000;

/** How much of the day has passed by a tick, 0 to 1: still at both ends, and quickest a quarter of the way in. */
export function turned(tick: number): number {
	const t = tick / LAST_TICK;
	return t * t * (10 + t * (-20 + t * (15 - 4 * t)));
}

export interface DayReplayDeps {
	now(): number;
	/** Shows the newest picture ready by this tick, and answers the tick of the one on screen. */
	draw(tick: number): number;
	every(ms: number, tick: () => void): () => void;
}

export class DayReplay {
	private inside = false;
	private stop: (() => void) | null = null;
	constructor(private readonly deps: DayReplayDeps) {}

	/** The pointer came to the icon or left it. A turn plays once a visit and always to its end. */
	pointer(inside: boolean) {
		if (this.inside === inside) return;
		this.inside = inside;
		if (inside) this.play();
	}

	click() {
		if (!this.inside) this.play();
	}

	end() {
		this.inside = false;
		this.finish();
	}

	private play() {
		if (this.stop) return;
		let start = this.deps.now();
		let moved = start;
		let shown = 0;
		this.stop = this.deps.every(TICK_MS, () => {
			const now = this.deps.now();
			let tick = Math.floor((now - start) / TICK_MS + 1e-9);
			if (tick > shown + STEP) {
				tick = shown + STEP;
				start = now - tick * TICK_MS;
			}
			if (tick >= LAST_TICK || now - moved > PATIENCE_MS) {
				this.finish();
				return;
			}
			if (tick <= shown) return;
			const up = this.deps.draw(tick);
			if (up > shown) {
				shown = up;
				moved = now;
			}
		});
		this.deps.draw(0);
	}

	private finish() {
		if (!this.stop) return;
		this.stop();
		this.stop = null;
		this.deps.draw(LAST_TICK);
	}
}
