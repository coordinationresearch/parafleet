import type {
	FleetPageChange,
	FleetPageChoices,
	FleetPageOffer,
	FleetPageStorageAnswer,
	FleetPageStorageCode,
	FleetPageStorageReply,
	FleetPageValue,
} from "shared/types/fleet-pages";
import { createStore } from "zustand/vanilla";
import type { StorageRequest } from "../readStorageRequest";

/** Calls that may wait their turn; a page that asks faster is refused. */
const MAX_QUEUED = 100;
/** How long the bar says what a press did. */
const OUTCOME_MS = 4_000;

export interface FleetPageChoicesClient {
	/** `isNear` reads this Mac's copy, and waits for no other Mac. */
	choices(
		viewId: string,
		isNear?: boolean,
	): Promise<FleetPageStorageAnswer<FleetPageChoices>>;
	saveChoice(
		input: FleetPageChange & { viewId: string; change: string },
	): Promise<FleetPageStorageAnswer<null>>;
	sendChoices(input: {
		viewId: string;
		send: string;
		changes: FleetPageChange[];
	}): Promise<FleetPageStorageAnswer<{ delivered: boolean }>>;
}

/**
 * How long the list has to stay the same before it can be sent. Under the time
 * it takes to go from an answer to Send, so the user never waits for it.
 */
export const SETTLE_MS = 250;
/** Three saves at the service's own limit. A page that never answers is given up on by then. */
const PRESS_MS = 30_000;
/** Before a press asks again, when the page has used up its saves. */
const RETRY_MS = 1_000;

export interface PageChoicesState {
	/** What differs from the user's last Send, and the page's picks the user left alone. */
	changes: FleetPageChange[];
	tones: FleetPageOffer["tones"];
	/** A session waits for the user's press. */
	isWaiting: boolean;
	/** Writes that wait on this Mac. */
	unsent: number;
	isSending: boolean;
	/** The user pressed Send's shortcut, and the list is about to go. */
	isPressed: boolean;
	/** What the user's last press did. `unsent` once it has had time to leave this Mac and hasn't. */
	outcome: "sent" | "saved" | "unsent" | null;
	/** Why the page's last change wasn't saved, or `send` for the user's press. */
	error: FleetPageStorageCode | "send" | null;
}

export const NO_CHOICES: PageChoicesState = {
	changes: [],
	tones: {},
	isWaiting: false,
	unsent: 0,
	isSending: false,
	isPressed: false,
	outcome: null,
	error: null,
};

type Post = (reply: FleetPageStorageReply) => void;

/** The newest thing the page did to one question while this view is open. */
interface Mine {
	/** Undefined for a call that was refused unread. */
	json: string | null | undefined;
	/** `saved` has landed, and `settled` is in what was read back too. */
	state: "waiting" | "saved" | "failed" | "settled";
}

interface Row extends FleetPageChange {
	entry?: Mine;
	/** The page's own pick, saved by nobody yet. */
	isPick?: boolean;
}

const CHANGED = { ok: false, code: "invalid" } as const;

const toPage = ({ key, json, updatedAt }: FleetPageValue) => ({
	key,
	value: JSON.parse(json) as unknown,
	updatedAt,
});

const isSame = (a: FleetPageChange, b: FleetPageChange) =>
	a.key === b.key && a.json === b.json;
const isSameList = (a: FleetPageChange[], b: FleetPageChange[]) =>
	JSON.stringify(a) === JSON.stringify(b);
const isNewer = (entry: Mine | undefined): entry is Mine =>
	entry?.state === "waiting" || entry?.state === "saved";

/**
 * The saved values of the page on screen. The page reads and writes them one
 * call at a time. Only the bar can send, and only the list it shows: a press
 * holds the page's own saves back, saves what of the list isn't saved, checks
 * the whole list against the service, and then sends it.
 */
export class PageChoices {
	readonly store = createStore<PageChoicesState>(() => NO_CHOICES);
	private last: Promise<unknown> = Promise.resolve();
	private queued = 0;
	/** The read at the end of the queue, for whoever asks before the next write. */
	private reading: Promise<FleetPageStorageAnswer<FleetPageChoices>> | null =
		null;
	private post: Post | null = null;
	/** Counts the page's loads: an answer to an earlier one is dropped. */
	private document = 0;
	/** What the page was last told, or wrote. */
	private known = new Map<string, string>();
	private lastTry: { changes: string; send: string } | null = null;
	private outcomeTimer: ReturnType<typeof setTimeout> | undefined;
	private failTimer: ReturnType<typeof setTimeout> | undefined;
	private isOutcomeOver = false;
	/** A look at the other Macs since the user's last Send has said what still waits here. */
	private isOutcomeRead = true;
	/** The user's press of Send's shortcut, until the list is sent or the press is over. */
	private pressed: {
		/** The page has the press, and has saved what it saves for one. */
		isHeard: boolean;
		/** The user clicked or typed in the page since. */
		isActed: boolean;
		timer?: ReturnType<typeof setTimeout>;
		expiry: ReturnType<typeof setTimeout>;
	} | null = null;
	/** What the service last said is saved, and what of it differs from the user's last Send. */
	private saved: Map<string, string> | null = null;
	private differs: FleetPageChange[] = [];
	/** Counts what makes a read begun earlier out of date. */
	private epoch = 0;
	private mine = new Map<string, Mine>();
	/** The page's own picks, by question. */
	private picks = new Map<string, string>();
	/** Done when the running Send is. */
	private hold: Promise<void> | null = null;
	/** The page's save that's on its way. */
	private writing: { key: string; done: Promise<unknown> } | null = null;

	constructor(
		private readonly client: FleetPageChoicesClient,
		private readonly viewId: string,
		private readonly outcomeMs = OUTCOME_MS,
		private readonly settleMs = SETTLE_MS,
		private readonly pressMs = PRESS_MS,
		private readonly retryMs = RETRY_MS,
	) {}

	stop(): void {
		this.document += 1;
		this.post = null;
		this.endPress();
		clearTimeout(this.outcomeTimer);
		clearTimeout(this.failTimer);
	}

	/** Answers the page. */
	async hear(request: StorageRequest, post: Post): Promise<void> {
		if (request.op === "ready") {
			this.document += 1;
			this.post = null;
			this.endPress();
			this.picks.clear();
			// The page shows what's saved again, so nothing of the user's looks taken.
			for (const [key, { state }] of this.mine) {
				if (state === "failed") this.mine.delete(key);
			}
			this.list();
		}
		const { document } = this;
		const reply = await this.answer(request);
		if (document !== this.document) return;
		post(reply);
		// The page may save again now that it has its answer.
		this.settle();
		if (request.op === "ready" && "ok" in reply && reply.ok) this.post = post;
	}

	/** The page's picks count as the user's answers once the user sends. */
	offer({ picks, tones }: FleetPageOffer): void {
		const offered = new Map(
			Object.entries(picks).map(([key, pick]) => [key, JSON.stringify(pick)]),
		);
		// The user's press was on the picks the user saw.
		if (JSON.stringify([...offered]) !== JSON.stringify([...this.picks])) {
			if (this.pressed) this.fail();
			this.endPress();
		}
		this.picks = offered;
		this.store.setState({ tones });
		this.list();
	}

	/** What a Send would take, in the page's order. */
	private rows(): Row[] {
		const { saved, differs, mine, picks } = this;
		if (!saved) return [];
		const rows = new Map<string, Row>(differs.map((row) => [row.key, row]));
		for (const [key, entry] of mine) {
			const { json, state } = entry;
			if (state === "failed") rows.delete(key);
			if (!isNewer(entry) || json === undefined) continue;
			// Nobody has heard of an answer that came and went.
			if (json !== null || saved.has(key) || rows.has(key)) {
				rows.set(key, { key, json, entry });
			}
		}
		for (const [key, json] of picks) {
			if (mine.has(key) || saved.has(key) || rows.has(key)) continue;
			rows.set(key, { key, json, isPick: true });
		}
		const order = [...picks.keys()];
		const place = ({ key }: Row) =>
			picks.has(key) ? order.indexOf(key) : order.length;
		return [...rows.values()].sort((a, b) => place(a) - place(b));
	}

	private list(): void {
		const changes = this.rows().map(({ key, json }) => ({ key, json }));
		if (isSameList(changes, this.store.getState().changes)) return;
		this.store.setState({ changes });
		this.settle();
	}

	/** Looks for what another Mac, or a session, changed. */
	refresh(): Promise<FleetPageStorageAnswer<FleetPageChoices>> {
		if (this.reading) return this.reading;
		const reading = this.inTurn(() => this.read()).finally(() => {
			if (this.reading === reading) this.reading = null;
		});
		this.reading = reading;
		return reading;
	}

	/**
	 * The user pressed Send's shortcut in the page. What the page saves from here until
	 * the user does something else there is part of it.
	 */
	press(): void {
		this.endPress();
		const expire = () => {
			if (!this.pressed) return;
			// A Send that's still running has the say until it ends.
			if (this.hold) {
				this.pressed.expiry = setTimeout(expire, this.pressMs);
				return;
			}
			this.endPress();
			if (this.store.getState().changes.length > 0) this.fail();
		};
		const expiry = setTimeout(expire, this.pressMs);
		this.pressed = { isHeard: false, isActed: false, expiry };
		this.store.setState({ isPressed: true });
	}

	heard(): void {
		if (!this.pressed) return;
		this.pressed.isHeard = true;
		this.settle();
	}

	acted(): void {
		if (this.pressed) this.pressed.isActed = true;
	}

	endPress(): void {
		clearTimeout(this.pressed?.timer);
		clearTimeout(this.pressed?.expiry);
		if (this.pressed) this.store.setState({ isPressed: false });
		this.pressed = null;
	}

	/** Starts the wait for a list that holds still over again. */
	private settle(): void {
		if (!this.pressed?.isHeard) return;
		clearTimeout(this.pressed.timer);
		this.pressed.timer = setTimeout(() => this.deliver(), this.settleMs);
	}

	private deliver(): void {
		const { changes, isSending } = this.store.getState();
		if (!this.saved || isSending) {
			this.settle();
			return;
		}
		this.endPress();
		if (this.hasFailed()) this.fail("unavailable");
		else void this.send(changes);
	}

	/** Whether the page still shows the user an answer that the list can't. */
	private hasFailed(): boolean {
		return [...this.mine.values()].some(({ state }) => state === "failed");
	}

	private fail(code: FleetPageStorageCode | "send" = "send"): void {
		this.store.setState(({ error }) => ({ error: error ?? code }));
		clearTimeout(this.failTimer);
		this.failTimer = setTimeout(() => this.endFailure(), this.outcomeMs);
	}

	/** With nothing left to send, the user has had time to read that it didn't go. */
	private endFailure(): void {
		const { error, changes } = this.store.getState();
		if (error === "send" && changes.length === 0) {
			this.store.setState({ error: null });
		}
	}

	/** Delivers the list that was on screen, or nothing. */
	async send(changes: FleetPageChange[]): Promise<void> {
		if (this.store.getState().isSending || changes.length === 0) return;
		this.endPress();
		if (!isSameList(changes, this.store.getState().changes)) {
			this.fail();
			return;
		}
		const rows = this.rows();
		this.store.setState(({ error }) => ({
			isSending: true,
			outcome: null,
			error: this.hasFailed() ? error : null,
		}));
		const { promise, resolve } = Promise.withResolvers<void>();
		this.hold = promise;
		this.epoch += 1;
		const delivered = await this.saveAndSend(changes, rows).catch(() => null);
		this.store.setState({ isSending: false });
		if (delivered === null) this.fail();
		else {
			// The list is safe on this Mac. A session that waits gets it from there.
			this.store.setState(({ isWaiting }) => ({
				outcome: delivered || isWaiting ? "sent" : "saved",
			}));
			this.list();
			this.isOutcomeOver = false;
			this.isOutcomeRead = false;
			clearTimeout(this.outcomeTimer);
			this.outcomeTimer = setTimeout(() => {
				this.isOutcomeOver = true;
				this.endOutcome();
			}, this.outcomeMs);
		}
		this.hold = null;
		resolve();
		this.reading = null;
		await this.refresh();
	}

	/** Whether a session took the list, or null when it couldn't go as it stands. */
	private async saveAndSend(
		changes: FleetPageChange[],
		rows: Row[],
	): Promise<boolean | null> {
		const { viewId } = this;
		const writing = this.writing;
		const until = Date.now() + this.pressMs;
		if (writing && rows.some(({ key }) => key === writing.key)) {
			await writing.done;
		}
		for (const { key, json, entry } of rows) {
			if (entry?.state === "failed") return null;
			if (entry?.state !== "waiting") continue;
			const saved = await this.whenAllowed(until, () =>
				this.write(key, json, entry),
			);
			if (!saved.ok) return null;
		}
		const list = JSON.stringify(changes);
		// Another view can answer at any time, so nothing is written or sent but
		// right after a look at what's saved here. Another Mac's answer counts once
		// this one has heard of it, as asking would keep the user waiting. Until then
		// what the user sees and sends is the newest.
		const landed = new Set<string>();
		const answer = await this.whenAllowed(until, async () => {
			for (;;) {
				const read = await this.read(true);
				if (!read.ok) return read;
				const now = new Map(
					read.value.values.map(({ key, json }) => [key, json]),
				);
				const left = rows.filter(
					({ key, isPick }) => isPick && !now.has(key) && !landed.has(key),
				);
				const isAsListed = rows.every(
					(row) =>
						(now.get(row.key) ?? null) === row.json || left.includes(row),
				);
				if (!isAsListed) return CHANGED;
				if (left.length === 0) {
					if (this.lastTry?.changes !== list) {
						this.lastTry = { changes: list, send: crypto.randomUUID() };
					}
					const { send } = this.lastTry;
					return this.client.sendChoices({ viewId, send, changes });
				}
				const saves = await Promise.all(
					left.map(async ({ key, json }) => {
						const entry: Mine = { json, state: "waiting" };
						const saved = await this.write(key, json, entry);
						if (!saved.ok) return saved;
						landed.add(key);
						// One the user gave meanwhile is the user's newest, and is saved after this Send.
						if (!this.mine.has(key)) this.mine.set(key, entry);
						return saved;
					}),
				);
				const refused = saves.filter((saved) => !saved.ok);
				const worst = refused.find(({ code }) => code !== "rate_limited");
				if (refused[0]) return worst ?? refused[0];
			}
		});
		if (!answer.ok) return null;
		this.lastTry = null;
		this.epoch += 1;
		for (const { key, json } of rows) {
			const entry = this.mine.get(key);
			if (entry?.state === "saved" && entry.json === json) {
				entry.state = "settled";
			}
		}
		this.differs = this.differs.filter(
			(change) => !changes.some((sent) => isSame(sent, change)),
		);
		return answer.value.delivered;
	}

	/** A page can use up its saves. Its own wait for this one, so there's room soon. */
	private async whenAllowed<T>(
		until: number,
		ask: () => Promise<FleetPageStorageAnswer<T>>,
	): Promise<FleetPageStorageAnswer<T>> {
		for (;;) {
			const answer = await ask();
			if (answer.ok || answer.code !== "rate_limited") return answer;
			if (Date.now() + this.retryMs > until) return answer;
			await new Promise((done) => setTimeout(done, this.retryMs));
		}
	}

	/** What waits on this Mac keeps the bar up until it has gone. */
	private endOutcome(): void {
		const { unsent, changes } = this.store.getState();
		if (changes.length > 0) this.store.setState({ outcome: null });
		else if (this.isOutcomeOver && this.isOutcomeRead) {
			this.store.setState(({ outcome }) => ({
				outcome: outcome && unsent > 0 ? "unsent" : null,
			}));
		}
	}

	private inTurn<T>(job: () => Promise<T>): Promise<T> {
		this.queued += 1;
		const done = this.last.then(job).finally(() => {
			this.queued -= 1;
		});
		this.last = done.catch(() => {});
		return done;
	}

	private async answer(
		request: StorageRequest,
	): Promise<FleetPageStorageReply> {
		const { id } = request;
		const refuse = (code: FleetPageStorageCode): FleetPageStorageReply => {
			this.store.setState({ error: code });
			this.list();
			return {
				id,
				ok: false,
				error: { code, message: `${code}: the page's call was refused` },
			};
		};
		const isFull = this.queued >= MAX_QUEUED;
		if ("key" in request && request.key !== undefined) {
			if (this.pressed?.isActed) this.endPress();
		}
		if (request.op === "refused") {
			if (request.key !== undefined) {
				this.mine.set(request.key, { json: undefined, state: "failed" });
			}
			return refuse(request.code);
		}
		if (request.op === "save") {
			const { key, json } = request;
			const entry: Mine = { json, state: isFull ? "failed" : "waiting" };
			this.mine.set(key, entry);
			if (isFull) return refuse("rate_limited");
			this.list();
			this.reading = null;
			const { document } = this;
			const saved = await this.inTurn(async () => {
				while (this.hold) await this.hold;
				// A Send has saved this one, or a newer one, already.
				const newest = this.mine.get(key)?.state;
				if (newest === "saved" || newest === "settled") {
					return { ok: true as const, value: null };
				}
				const done = this.save(key, json, entry, document);
				this.writing = { key, done };
				return done.finally(() => {
					this.writing = null;
				});
			});
			if (!saved.ok) return refuse(saved.code);
			return { id, ok: true, writable: true };
		}
		if (isFull) return refuse("rate_limited");
		const { document } = this;
		const read = await this.refresh();
		if (!read.ok) {
			const { code } = read;
			const message = `${code}: the page's call was refused`;
			return { id, ok: false, error: { code, message } };
		}
		const { writable, values } = read.value;
		if (document === this.document) this.learn(values);
		return { id, ok: true, writable, values: values.map(toPage) };
	}

	private async save(
		key: string,
		json: string | null,
		entry: Mine,
		document: number,
	): Promise<FleetPageStorageAnswer<null>> {
		const saved = await this.write(key, json, entry);
		if (saved.ok) {
			if (this.store.getState().error !== "send" && !this.hasFailed()) {
				this.store.setState({ error: null });
			}
			void this.refresh();
			return saved;
		}
		entry.state = "failed";
		// A page that has loaded again never showed the user this one.
		if (document !== this.document && this.mine.get(key) === entry) {
			this.mine.delete(key);
		}
		return saved;
	}

	private async write(
		key: string,
		json: string | null,
		entry: Mine,
	): Promise<FleetPageStorageAnswer<null>> {
		const { viewId } = this;
		const change = crypto.randomUUID();
		const saved = await this.client.saveChoice({ viewId, change, key, json });
		if (!saved.ok) return saved;
		entry.state = "saved";
		// The page doesn't know of a pick saved for it until it's told.
		if (this.mine.get(key) === entry) {
			if (json === null) this.known.delete(key);
			else this.known.set(key, json);
		}
		return saved;
	}

	private async read(
		isNear = false,
	): Promise<FleetPageStorageAnswer<FleetPageChoices>> {
		const { epoch } = this;
		const landed = [...this.mine.values()].filter(
			({ state }) => state === "saved",
		);
		const read = await this.client.choices(this.viewId, isNear);
		if (epoch !== this.epoch) return read;
		if (!isNear) this.isOutcomeRead = true;
		if (!read.ok) {
			this.endOutcome();
			return read;
		}
		const { changes, waiting, unsent, values } = read.value;
		this.differs = changes;
		const saved = new Map(values.map(({ key, json }) => [key, json]));
		this.saved = saved;
		for (const entry of landed) entry.state = "settled";
		for (const [key, entry] of this.mine) {
			// A save that was given up on can still land.
			const isThere = (saved.get(key) ?? null) === entry.json;
			if (entry.state === "failed" && isThere) entry.state = "settled";
		}
		const { changes: shown } = this.store.getState();
		this.list();
		const { changes: listed } = this.store.getState();
		this.store.setState(({ error }) => ({
			// Only a look at the other Macs can say these.
			...(isNear ? {} : { isWaiting: waiting, unsent }),
			error:
				error === "send" && shown.length > 0 && listed.length === 0
					? null
					: error,
		}));
		// The user's press was on the list the user saw. What the user does in the page is listed
		// before it's saved, so this is someone else's.
		const isIn = (rows: FleetPageChange[], row: FleetPageChange) =>
			rows.some((other) => isSame(other, row));
		const isAsPressed =
			listed.every((row) => isIn(shown, row)) &&
			// One put back to what the user last sent is saved as the user saw it, and needs no Send.
			shown.every(
				(row) => isIn(listed, row) || (saved.get(row.key) ?? null) === row.json,
			);
		if (this.pressed && !isAsPressed) {
			this.endPress();
			this.fail();
		}
		this.endOutcome();
		// The page's own later writes would look undone by an older value.
		const isLast = ![...this.mine.values()].some(isNewer);
		if (this.post && isLast && this.isNews(values)) {
			this.learn(values);
			this.post({ type: "changed", values: values.map(toPage) });
		}
		return read;
	}

	private isNews(values: FleetPageValue[]): boolean {
		return (
			values.length !== this.known.size ||
			values.some(({ key, json }) => this.known.get(key) !== json)
		);
	}

	private learn(values: FleetPageValue[]): void {
		this.known = new Map(values.map(({ key, json }) => [key, json]));
	}
}
