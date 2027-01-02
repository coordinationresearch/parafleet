import { beforeEach, describe, expect, test } from "bun:test";
import type {
	FleetPageChange,
	FleetPageStorageCode,
	FleetPageStorageReply,
} from "shared/types/fleet-pages";
import type { StorageRequest } from "../readStorageRequest";
import { type FleetPageChoicesClient, PageChoices } from "./pageChoices";

/** The app's side of `serve`: what's saved, and what the user last sent. */
class FakeStore implements FleetPageChoicesClient {
	values = new Map<string, string>();
	sent = new Map<string, string>();
	sends: { send: string; changes: FleetPageChange[] }[] = [];
	waiting = false;
	unsent = 0;
	/** Nothing says a session took a Send. */
	isSlow = false;
	refusal: FleetPageStorageCode | null = null;
	/** Set, each write waits for it. */
	writing: Promise<void> | null = null;
	refusedKeys = new Set<string>();
	/** How many more writes are one too many. */
	floods = 0;

	async choices(_viewId?: string, _isNear?: boolean) {
		if (this.refusal) return { ok: false as const, code: this.refusal };
		const { waiting, unsent } = this;
		const values = [...this.values].map(([key, json]) => ({
			key,
			json,
			updatedAt: "2026-12-29T12:00:00Z",
		}));
		const changes: FleetPageChange[] = values
			.filter(({ key, json }) => this.sent.get(key) !== json)
			.map(({ key, json }) => ({ key, json }));
		for (const key of this.sent.keys()) {
			if (!this.values.has(key)) changes.push({ key, json: null });
		}
		const value = { writable: true, waiting, unsent, values, changes };
		return { ok: true as const, value };
	}

	async saveChoice({ key, json }: FleetPageChange) {
		await this.writing;
		if (this.floods > 0) {
			this.floods -= 1;
			return { ok: false as const, code: "rate_limited" as const };
		}
		if (this.refusedKeys.has(key)) {
			return { ok: false as const, code: "unavailable" as const };
		}
		if (this.refusal) return { ok: false as const, code: this.refusal };
		if (json === null) this.values.delete(key);
		else this.values.set(key, json);
		return { ok: true as const, value: null };
	}

	async sendChoices({
		send,
		changes,
	}: {
		send: string;
		changes: FleetPageChange[];
	}) {
		this.sends.push({ send, changes });
		if (this.refusal) return { ok: false as const, code: this.refusal };
		for (const { key, json } of changes) {
			if (json) this.sent.set(key, json);
			else this.sent.delete(key);
		}
		return {
			ok: true as const,
			value: { delivered: this.waiting && !this.isSlow },
		};
	}
}

const SETTLE = 20;
const GIVE_UP = 120;
const viewOf = (store: FakeStore) =>
	new PageChoices(store, "view-1", 5, SETTLE, GIVE_UP, SETTLE);
let service: FakeStore;
let choices: PageChoices;
let told: FleetPageStorageReply[];
let ids = 0;
const post = (reply: FleetPageStorageReply) => void told.push(reply);
const ask = (request: Record<string, unknown>) =>
	choices.hear({ id: ++ids, ...request } as StorageRequest, post);
const save = (key: string, json: string | null) =>
	ask({ op: "save", key, json });
const state = () => choices.store.getState();
const pushes = () => told.filter((reply) => "type" in reply);

beforeEach(() => {
	service = new FakeStore();
	choices = viewOf(service);
	told = [];
	ids = 0;
});

describe("the page", () => {
	test("reads what was saved, and its write becomes a change", async () => {
		service.values.set("ship", "true");
		await ask({ op: "ready" });
		expect(told).toEqual([
			{
				id: 1,
				ok: true,
				writable: true,
				values: [
					{ key: "ship", value: true, updatedAt: "2026-12-29T12:00:00Z" },
				],
			},
		]);
		await save("note", '"Blue"');
		await choices.refresh();
		expect(told[1]).toEqual({ id: 2, ok: true, writable: true });
		expect(state().changes).toContainEqual({ key: "note", json: '"Blue"' });
		expect(pushes()).toEqual([]);
	});

	test("writes land in the order it made them", async () => {
		const asked = ["1", "2", "3"].map((json) => save("n", json));
		await Promise.all(asked);
		expect(service.values.get("n")).toBe("3");
	});

	test("hears what another Mac changed, but never its own older value", async () => {
		await ask({ op: "ready" });
		service.values.set("ship", "true");
		await choices.refresh();
		expect(pushes()).toHaveLength(1);
		await choices.refresh();
		expect(pushes()).toHaveLength(1);

		service.values.set("ship", "false");
		const looking = choices.refresh();
		const saving = save("ship", "true");
		await Promise.all([looking, saving]);
		await choices.refresh();
		expect(pushes()).toHaveLength(1);
	});

	test("an answer to the page before a reload isn't given to the one after", async () => {
		await ask({ op: "ready" });
		const saving = save("ship", "true");
		const again = ask({ op: "ready" });
		await Promise.all([saving, again]);
		expect(told.map((reply) => "id" in reply && reply.id)).toEqual([1, 3]);
		expect(service.values.get("ship")).toBe("true");
	});

	test("that asks without end is refused, and the user can still send", async () => {
		service.values.set("ship", "true");
		await choices.refresh();
		const { promise, resolve } = Promise.withResolvers<void>();
		service.writing = promise;
		const asked = Array.from({ length: 150 }, (_, i) => save("n", String(i)));
		const sending = choices.send([{ key: "ship", json: "true" }]);
		await Bun.sleep(0);
		expect(service.sends).toHaveLength(1);
		resolve();
		await Promise.all([...asked, sending]);
		const refused = told.filter((reply) => "ok" in reply && !reply.ok);
		expect(refused).toHaveLength(50);
		// The last one it asked for is among them, and the page still shows it.
		expect(state().error).toBe("rate_limited");
	});

	test("a refused write says why until one works", async () => {
		service.refusal = "quota_exceeded";
		await save("ship", "true");
		expect(told[0]).toMatchObject({
			ok: false,
			error: { code: "quota_exceeded" },
		});
		expect(state().error).toBe("quota_exceeded");
		service.refusal = null;
		await save("ship", "true");
		expect(state().error).toBeNull();
	});
});

describe("Send", () => {
	const list = [{ key: "ship", json: "true" }];
	beforeEach(async () => {
		service.values.set("ship", "true");
		await choices.refresh();
	});

	test("a list that's no longer on screen isn't sent", async () => {
		const shown = state().changes;
		await save("ship", '"delete"');
		await choices.send(shown);
		expect(service.sends).toEqual([]);
		expect(state().error).toBe("send");
		expect(state().changes).toEqual([{ key: "ship", json: '"delete"' }]);
	});

	test("an answer changed on another Mac stops it, and is what's listed then", async () => {
		service.values.set("ship", "false");
		await choices.send(list);
		expect(service.sends).toEqual([]);
		expect(state()).toMatchObject({
			error: "send",
			isSending: false,
			changes: [{ key: "ship", json: "false" }],
		});
	});

	test("one that stops before it goes doesn't make the last a new Send", async () => {
		const take = service.sendChoices.bind(service);
		service.sendChoices = async (input) => {
			service.sends.push(input);
			service.sendChoices = take;
			return { ok: false as const, code: "unavailable" as const };
		};
		await choices.send(list);
		service.values.set("ship", "false");
		await choices.refresh();
		service.values.set("ship", "1");
		await choices.send(state().changes);
		expect(service.sends).toHaveLength(1);
		service.values.set("ship", "true");
		await choices.refresh();
		await choices.send(list);
		expect(service.sends[1]?.send).toBe(service.sends[0]?.send as string);
	});

	test("one that finds nothing left to send says it didn't go, then clears", async () => {
		await choices.send(list);
		service.values.set("ship", "false");
		await choices.refresh();
		service.values.set("ship", "true");
		const sending = choices.send(state().changes);
		await sending;
		expect(service.sends).toHaveLength(1);
		expect(state()).toMatchObject({ changes: [], error: "send" });
		await Bun.sleep(20);
		expect(state().error).toBeNull();
	});

	test("a read begun before it can't bring back what it sent", async () => {
		const look = service.choices.bind(service);
		const old = await look();
		const { promise, resolve } = Promise.withResolvers<void>();
		service.choices = async () => {
			service.choices = look;
			await promise;
			return old;
		};
		const looking = choices.refresh();
		await Bun.sleep(0);
		const sending = choices.send(list);
		await Bun.sleep(5);
		expect(service.sends).toHaveLength(1);
		resolve();
		await looking;
		expect(state().changes).toEqual([]);
		await sending;
	});

	test("says whether a session took it, then goes", async () => {
		service.waiting = true;
		await choices.send(list);
		expect(state()).toMatchObject({ changes: [], outcome: "sent" });
		await Bun.sleep(10);
		expect(state().outcome).toBeNull();
	});

	test("waits for no other Mac, and is sent once it's safe on this one", async () => {
		service.waiting = true;
		await choices.refresh();
		const look = service.choices.bind(service);
		const far = Promise.withResolvers<void>();
		service.choices = async (_?: string, isNear?: boolean) => {
			if (!isNear) await far.promise;
			return look();
		};
		service.unsent = 2;
		service.isSlow = true;
		const sending = choices.send(list);
		await Bun.sleep(0);
		expect(state()).toMatchObject({ isSending: false, outcome: "sent" });
		// Nothing has said yet whether it left this Mac, so the bar stays.
		await Bun.sleep(20);
		expect(state()).toMatchObject({ outcome: "sent", unsent: 0 });
		far.resolve();
		await sending;
		expect(state()).toMatchObject({ outcome: "unsent", unsent: 2 });
	});

	test("goes when nothing can say whether it left this Mac", async () => {
		const look = service.choices.bind(service);
		service.choices = async (_?: string, isNear?: boolean) =>
			isNear ? look() : { ok: false, code: "unavailable" };
		await choices.send(list);
		await Bun.sleep(20);
		expect(state().outcome).toBeNull();
	});

	test("stays up while it waits on this Mac", async () => {
		service.unsent = 1;
		await choices.send(list);
		await Bun.sleep(10);
		expect(state()).toMatchObject({ outcome: "unsent", unsent: 1 });
		service.unsent = 0;
		await choices.refresh();
		expect(state().outcome).toBeNull();
	});

	test("pressed again after a failure, it's the same Send", async () => {
		const take = service.sendChoices.bind(service);
		service.sendChoices = async (input) => {
			await take(input);
			service.sendChoices = take;
			service.sent.clear();
			return { ok: false as const, code: "unavailable" as const };
		};
		await choices.send(list);
		expect(state()).toMatchObject({ error: "send", changes: list });
		await choices.send(list);
		const [first, again] = service.sends;
		expect(again?.send).toBe(first?.send as string);
		expect(state().error).toBeNull();
	});
});

test("a service that can't save leaves nothing to show", async () => {
	service.refusal = "unavailable";
	await choices.refresh();
	await ask({ op: "ready" });
	expect(told[0]).toMatchObject({ ok: false });
	expect(state()).toMatchObject({ changes: [], outcome: null, error: null });
});

describe("Send's shortcut", () => {
	const quiet = () => Bun.sleep(SETTLE * 3);
	const sent = () => service.sends.map(({ changes }) => changes);
	const ship = { key: "ship", json: "true" };
	/** Holds every write until it's called. */
	const holdWrites = () => {
		let land = () => {};
		service.writing = new Promise((done) => {
			land = done;
		});
		return () => {
			service.writing = null;
			land();
		};
	};
	const press = () => {
		choices.press();
		choices.heard();
	};
	beforeEach(async () => {
		service.waiting = true;
		await ask({ op: "ready" });
	});

	test("a press sends once the list holds still, and only once", async () => {
		await save("ship", "true");
		await choices.refresh();
		press();
		expect(sent()).toEqual([]);
		expect(state().isPressed).toBe(true);
		await quiet();
		expect(state().isPressed).toBe(false);
		expect(sent()).toEqual([[ship]]);
		await save("note", "1");
		await quiet();
		expect(sent()).toHaveLength(1);
	});

	test("a press waits until the page has heard it", async () => {
		await save("ship", "false");
		choices.press();
		await quiet();
		expect(sent()).toEqual([]);
		await save("ship", "true");
		choices.heard();
		await quiet();
		expect(sent()).toEqual([[ship]]);
	});

	test("a save slower than the half second still goes with its press", async () => {
		await save("ship", "false");
		await choices.refresh();
		const land = holdWrites();
		choices.press();
		const slow = save("ship", "true");
		choices.heard();
		await quiet();
		await quiet();
		expect(sent()).toEqual([]);
		land();
		await slow;
		await quiet();
		expect(sent()).toEqual([[ship]]);
	});

	test("picks saved one after another go together", async () => {
		press();
		for (const key of ["a", "b", "c"]) {
			await save(key, "1");
			await Bun.sleep(SETTLE / 4);
		}
		await quiet();
		expect(sent()).toEqual([
			["a", "b", "c"].map((key) => ({ key, json: "1" })),
		]);
	});

	test("a failed save stops the press after another key saves, until that key saves", async () => {
		await save("ship", "false");
		service.refusedKeys.add("ship");
		choices.press();
		await Promise.all([save("ship", "true"), save("note", "1")]);
		choices.heard();
		await quiet();
		expect(sent()).toEqual([]);
		expect(state().error).toBe("unavailable");
		service.refusedKeys.clear();
		await save("ship", "true");
		press();
		await quiet();
		expect(sent()).toEqual([[ship, { key: "note", json: "1" }]]);
	});

	test("an older save landing doesn't clear a newer refused one", async () => {
		const land = holdWrites();
		choices.press();
		const older = save("ship", "true");
		await ask({ op: "refused", code: "quota_exceeded", key: "ship" });
		choices.heard();
		land();
		await older;
		await quiet();
		expect(sent()).toEqual([]);
	});

	test("a failed read after a save sends nothing, and the next press looks again", async () => {
		await save("ship", "false");
		await choices.refresh();
		const look = service.choices.bind(service);
		service.choices = async () => ({ ok: false, code: "unavailable" });
		choices.press();
		await save("ship", "true");
		choices.heard();
		await quiet();
		expect(sent()).toEqual([]);
		service.choices = look;
		press();
		await quiet();
		expect(sent()).toEqual([[ship]]);
	});

	test("a press with nothing to send is over after the half second", async () => {
		press();
		await quiet();
		await save("ship", "true");
		await quiet();
		expect(sent()).toEqual([]);
	});

	test("a save after the user acts ends the press", async () => {
		const land = holdWrites();
		choices.press();
		const first = save("note", "1");
		choices.heard();
		choices.acted();
		const next = save("ship", "true");
		land();
		await Promise.all([first, next]);
		await quiet();
		expect(sent()).toEqual([]);
	});

	test("acting without a save doesn't end it", async () => {
		await save("ship", "true");
		press();
		choices.acted();
		await quiet();
		expect(sent()).toEqual([[ship]]);
	});

	test.each([
		["a reload", () => ask({ op: "ready" })],
		["leaving", () => choices.endPress()],
		["closing it", () => choices.stop()],
	])("%s ends it", async (_, end) => {
		await save("ship", "true");
		press();
		await end();
		await quiet();
		expect(sent()).toEqual([]);
	});

	test("the button's Send ends it, so the list goes once", async () => {
		await save("ship", "true");
		await choices.refresh();
		press();
		await choices.send(state().changes);
		await save("note", "1");
		await quiet();
		expect(sent()).toEqual([[ship]]);
	});
});

describe("the picks the user left alone", () => {
	const picks = { a: "Build", b: "Later", c: "Build" };
	const offered = [
		{ key: "a", json: '"Build"' },
		{ key: "b", json: '"Later"' },
		{ key: "c", json: '"Build"' },
	];
	const open = async () => {
		await ask({ op: "ready" });
		choices.offer({ picks, tones: { Build: "ok" } });
	};

	test("are listed at once, saved by nobody until the user sends", async () => {
		await open();
		expect(state().changes).toEqual(offered);
		expect(state().tones).toEqual({ Build: "ok" });
		expect(service.values.size).toBe(0);
		await choices.send(state().changes);
		expect(service.sends.map(({ changes }) => changes)).toEqual([offered]);
		expect([...service.values.keys()]).toEqual(["a", "b", "c"]);
		expect(state().changes).toEqual([]);
	});

	test("the user's own answer takes a pick's place in the list", async () => {
		await open();
		await save("b", '"Build"');
		await choices.refresh();
		expect(state().changes).toEqual([
			offered[0],
			{ key: "b", json: '"Build"' },
			offered[2],
		] as FleetPageChange[]);
	});

	test("one the user answered before, or sent, isn't offered again", async () => {
		service.values.set("a", '"Later"');
		service.sent.set("a", '"Later"');
		await open();
		expect(state().changes).toEqual(offered.slice(1));
	});

	/** Holds every write until it's called. */
	const holdWrites = () => {
		const { promise, resolve } = Promise.withResolvers<void>();
		service.writing = promise;
		return () => {
			service.writing = null;
			resolve();
		};
	};
	const sent = () => service.sends.map(({ changes }) => changes);

	test("the user's answer is listed before it's saved, and a press waits for it", async () => {
		await open();
		const land = holdWrites();
		const saving = save("a", '"Later"');
		const list = [{ key: "a", json: '"Later"' }, ...offered.slice(1)];
		expect(state().changes).toEqual(list);
		const sending = choices.send(state().changes);
		await Bun.sleep(5);
		expect(sent()).toEqual([]);
		land();
		await Promise.all([saving, sending]);
		expect(sent()).toEqual([list]);
		expect(service.values.get("a")).toBe('"Later"');
	});

	test("the pick the user replaced, still on the button as the user presses, isn't sent", async () => {
		await open();
		const list = state().changes;
		await Promise.all([save("a", '"Later"'), choices.send(list)]);
		await choices.refresh();
		expect(sent()).toEqual([]);
		expect(service.values.get("a")).toBe('"Later"');
		expect(state().changes).toEqual([
			{ key: "a", json: '"Later"' },
			...offered.slice(1),
		]);
	});

	test("one whose answer wasn't saved doesn't come back", async () => {
		await open();
		service.refusedKeys.add("a");
		await save("a", '"Skip"');
		expect(state().changes).toEqual(offered.slice(1));
		await choices.send(state().changes);
		expect(sent()).toEqual([offered.slice(1)]);
		expect(service.values.has("a")).toBe(false);
	});

	test("it does after a reload, where the page shows it again", async () => {
		await open();
		service.refusedKeys.add("a");
		await save("a", '"Skip"');
		await open();
		expect(state().changes).toEqual(offered);
	});

	test("a removed answer stays removed", async () => {
		service.values.set("a", '"Later"');
		service.sent.set("a", '"Later"');
		await open();
		const removing = save("a", null);
		expect(state().changes[0]).toEqual({ key: "a", json: null });
		await Promise.all([removing, choices.send(state().changes)]);
		expect(sent()).toEqual([[{ key: "a", json: null }, ...offered.slice(1)]]);
		await choices.refresh();
		expect(service.values.has("a")).toBe(false);
		expect(state().changes).toEqual([]);
	});

	test("an answer from another view stops the press, and goes with the next", async () => {
		await open();
		const other = viewOf(service);
		await other.hear({ id: 1, op: "save", key: "a", json: '"Later"' }, post);
		await choices.send(state().changes);
		expect(sent()).toEqual([]);
		expect(service.values.get("a")).toBe('"Later"');
		const list = [{ key: "a", json: '"Later"' }, ...offered.slice(1)];
		expect(state().changes).toEqual(list);
		await choices.send(state().changes);
		expect(sent()).toEqual([list]);
	});

	test("an answer the user gives during a press is saved after it", async () => {
		await open();
		const land = holdWrites();
		const sending = choices.send(state().changes);
		await Bun.sleep(0);
		const saving = save("a", '"Later"');
		land();
		await Promise.all([sending, saving]);
		await choices.refresh();
		expect(sent()).toEqual([offered]);
		expect(service.values.get("a")).toBe('"Later"');
		expect(state().changes).toEqual([{ key: "a", json: '"Later"' }]);
	});

	test("a press with no saves left goes on once there are some", async () => {
		await open();
		service.floods = 4;
		await choices.send(state().changes);
		expect(sent()).toEqual([offered]);
		expect(state().error).toBeNull();
	});

	test("one that never gets any says so, and can be pressed again", async () => {
		await open();
		service.floods = 1_000;
		await choices.send(state().changes);
		expect(sent()).toEqual([]);
		expect(state()).toMatchObject({ error: "send", isSending: false });
		service.floods = 0;
		await choices.send(state().changes);
		expect(sent()).toEqual([offered]);
	});

	test("an answer from another view while saves are refused isn't written over", async () => {
		await open();
		service.floods = 3;
		const sending = choices.send(state().changes);
		await Bun.sleep(SETTLE / 2);
		service.values.set("a", '"Later"');
		await sending;
		expect(sent()).toEqual([]);
		expect(service.values.get("a")).toBe('"Later"');
		expect(state().error).toBe("send");
	});

	test("an answer changed while the picks are saved stops it", async () => {
		await open();
		await save("a", '"Build"');
		await choices.refresh();
		const land = holdWrites();
		const sending = choices.send(state().changes);
		await Bun.sleep(5);
		service.values.set("a", '"Skip"');
		land();
		await sending;
		expect(sent()).toEqual([]);
		expect(state()).toMatchObject({ error: "send", isSending: false });
	});

	test("the shortcut sends nothing another view changed since", async () => {
		await open();
		choices.press();
		choices.heard();
		service.values.set("a", '"Skip"');
		await choices.refresh();
		await Bun.sleep(SETTLE * 3);
		expect(sent()).toEqual([]);
		expect(state().error).toBe("send");
	});

	test("and says so when another view took the only one", async () => {
		service.sent.set("ship", '"Build"');
		service.values.set("ship", '"Skip"');
		await choices.refresh();
		choices.press();
		choices.heard();
		service.values.set("ship", '"Build"');
		await choices.refresh();
		expect(sent()).toEqual([]);
		expect(state()).toMatchObject({ changes: [], error: "send" });
	});

	test("nor the rest of a list another view took one from", async () => {
		service.sent.set("a", '"Build"');
		service.values.set("a", '"Skip"');
		await open();
		choices.press();
		choices.heard();
		service.values.set("a", '"Build"');
		await choices.refresh();
		await Bun.sleep(SETTLE * 3);
		expect(sent()).toEqual([]);
		expect(state().error).toBe("send");
	});

	test("one the user put back to what the user last sent doesn't hold up the rest", async () => {
		service.sent.set("a", '"Build"');
		service.values.set("a", '"Skip"');
		await open();
		choices.press();
		await save("a", '"Build"');
		choices.heard();
		await Bun.sleep(SETTLE * 3);
		expect(sent()).toEqual([offered.slice(1)]);
	});

	test("a press during a Send leaves it running", async () => {
		await open();
		const { promise, resolve } = Promise.withResolvers<void>();
		const take = service.sendChoices.bind(service);
		service.sendChoices = async (input) => {
			await promise;
			return take(input);
		};
		const sending = choices.send(state().changes);
		choices.press();
		choices.heard();
		await Bun.sleep(GIVE_UP + 40);
		expect(state()).toMatchObject({ isSending: true, error: null });
		resolve();
		await sending;
		expect(sent()).toEqual([offered]);
	});

	test("an answer that wasn't saved is still said to be after another one is", async () => {
		await open();
		service.refusedKeys.add("a");
		await save("a", '"Skip"');
		await save("b", '"Build"');
		expect(state().error).toBe("unavailable");
		await choices.send(state().changes);
		expect(state().error).toBe("unavailable");
	});

	test("a press the page never hears says so", async () => {
		await open();
		choices.press();
		await Bun.sleep(GIVE_UP + 20);
		expect(sent()).toEqual([]);
		expect(state().error).toBe("send");
	});

	test("a pick that can't be saved sends nothing, and the next press goes on", async () => {
		await open();
		service.refusedKeys.add("b");
		await choices.send(state().changes);
		expect(service.sends).toEqual([]);
		expect(state().error).toBe("send");
		service.refusedKeys.clear();
		await choices.refresh();
		expect(state().changes).toEqual(offered);
		await choices.send(state().changes);
		expect(service.sends.map(({ changes }) => changes)).toEqual([offered]);
		expect(state().error).toBeNull();
	});

	test("Send's shortcut takes them too", async () => {
		await open();
		choices.press();
		choices.heard();
		await new Promise((done) => setTimeout(done, SETTLE * 3));
		expect(service.sends.map(({ changes }) => changes)).toEqual([offered]);
	});

	test("new picks end a press that was on the old ones", async () => {
		await open();
		choices.press();
		choices.heard();
		choices.offer({ picks: { a: "Skip" }, tones: {} });
		await new Promise((done) => setTimeout(done, SETTLE * 3));
		expect(service.sends).toEqual([]);
		expect(state().changes).toEqual([{ key: "a", json: '"Skip"' }]);
		expect(state().error).toBe("send");
	});

	test("new picks in the middle of a send leave none of it unsaved", async () => {
		await open();
		let write = () => {};
		service.writing = new Promise((done) => {
			write = done;
		});
		const sending = choices.send(state().changes);
		choices.offer({ picks: {}, tones: {} });
		write();
		await sending;
		expect(service.sends.map(({ changes }) => changes)).toEqual([offered]);
		expect([...service.values.keys()]).toEqual(["a", "b", "c"]);
	});

	test("an answer that fails after a press still stops the shortcut", async () => {
		await open();
		const land = holdWrites();
		const sending = choices.send(state().changes);
		await Bun.sleep(0);
		const failing = save("c", '"Skip"');
		const write = service.saveChoice.bind(service);
		service.saveChoice = async (change) =>
			change.json === '"Skip"'
				? { ok: false as const, code: "unavailable" as const }
				: write(change);
		land();
		await Promise.all([sending, failing]);
		await save("d", '"More"');
		choices.press();
		choices.heard();
		await Bun.sleep(SETTLE * 3);
		expect(sent()).toEqual([offered]);
	});

	test("the page is told they're saved", async () => {
		await open();
		await choices.send(state().changes);
		const [push] = pushes();
		expect(push && "values" in push && push.values.length).toBe(3);
	});

	test("a page that loads again offers its own", async () => {
		await open();
		await ask({ op: "ready" });
		expect(state().changes).toEqual([]);
	});
});
