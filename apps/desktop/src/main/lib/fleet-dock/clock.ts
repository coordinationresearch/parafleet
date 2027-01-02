import { readFileSync } from "node:fs";

// Fleet: which hour of the artwork's day the Dock icon shows. The sun's height at the main city of the Mac's time zone picks
// it, so the icon's dawn comes at dawn, and no location is read.

/** Rows of [the sun's height in degrees, the artwork's hour]: `up` from midnight to noon, `down` from noon to midnight. */
export interface SunTable {
	up: [number, number][];
	down: [number, number][];
}

export interface Place {
	latitude: number;
	longitude: number;
}

const RAD = Math.PI / 180;
const OBLIQUITY = RAD * 23.4397;
/** The sun this far down is a night dark enough for the artwork's midnight. */
const DARK = -6;
/** Two hours of the sun's turn. */
const ROOM = Math.PI / 6;

const daysSince2000 = (ms: number) =>
	ms / 86_400_000 - 0.5 + 2_440_588 - 2_451_545;

function sunAt(days: number) {
	const m = RAD * (357.5291 + 0.98560028 * days);
	const center =
		RAD *
		(1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
	const l = m + center + RAD * 102.9372 + Math.PI;
	return {
		ra: Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY), Math.cos(l)),
		dec: Math.asin(Math.sin(OBLIQUITY) * Math.sin(l)),
	};
}

const between = (a: number, b: number, t: number) =>
	a + (b - a) * Math.min(1, Math.max(0, t));

/** The hour the rows give a height, which stays inside them. */
function hourIn(table: [number, number][], height: number): number {
	const rows = [...table].sort((a, b) => a[0] - b[0]);
	const next = rows.findIndex((row) => row[0] >= height);
	const high = rows[next];
	const low = rows[next - 1];
	if (!high) return rows[rows.length - 1]?.[1] ?? 0;
	if (!low) return high[1];
	return between(low[1], high[1], (height - low[0]) / (high[0] - low[0]));
}

/**
 * The artwork's hour, 0 to 24. Between two rows it follows the sun's height. Past the highest row the sun reaches that day it runs
 * evenly with the time through noon, and past the lowest evenly through midnight, so a winter noon or a summer midnight, where
 * the sun never gets to the table's end, doesn't jump. A row counts only when the sun stays past it for two hours on each side.
 */
export function artHour(ms: number, place: Place, table: SunTable): number {
	const days = daysSince2000(ms);
	const phi = RAD * place.latitude;
	const angle =
		RAD * (280.16 + 360.9856235 * days) +
		RAD * place.longitude -
		sunAt(days).ra;
	// The sun's turn past noon, from -π to π.
	const turn = angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
	const toPeak =
		Math.abs(turn) <= Math.PI / 2
			? -turn
			: turn < 0
				? -Math.PI - turn
				: Math.PI - turn;
	const { dec } = sunAt(days + toPeak / (2 * Math.PI));
	const across = Math.cos(phi) * Math.cos(dec);
	const along = Math.sin(phi) * Math.sin(dec);
	const height =
		Math.asin(Math.min(1, Math.max(-1, along + across * Math.cos(turn)))) / RAD;
	// How far from noon the sun crosses a height today, or null when it doesn't.
	const crosses = (at: number) => {
		const c = (Math.sin(RAD * at) - along) / across;
		return across > 1e-9 && Math.abs(c) < 1 ? Math.acos(c) : null;
	};
	const reached = (wanted: (height: number) => boolean) =>
		table.up.flatMap(([row]) => {
			const half = wanted(row) ? crosses(row) : null;
			return half === null ? [] : [{ row, half }];
		});
	const midnight = (hour: number) => (hour >= 24 ? hour - 24 : hour);
	const lowest = table.up[0]?.[0] ?? 0;
	const highest = table.up[table.up.length - 1]?.[0] ?? 0;

	// Through noon, from the last row the sun climbs past to the same height coming down.
	if (height >= 0 || height > highest) {
		const rows = reached((row) => row >= 0);
		const top = rows.findLast(({ half }) => half >= ROOM) ?? rows[0];
		if (top && height > top.row)
			return between(
				hourIn(table.up, top.row),
				hourIn(table.down, top.row),
				(turn + top.half) / (2 * top.half),
			);
		if (height > highest)
			return between(
				hourIn(table.up, highest),
				hourIn(table.down, highest),
				(turn + Math.PI) / (2 * Math.PI),
			);
	}
	// Through midnight, from the last row it sinks past to the same height coming up.
	if (height < DARK) {
		const rows = reached((row) => row <= DARK);
		const bottom =
			rows.find(({ half }) => Math.PI - half >= ROOM) ?? rows[rows.length - 1];
		const after = turn < 0 ? turn + 2 * Math.PI : turn;
		if (bottom && height < bottom.row)
			return midnight(
				between(
					hourIn(table.down, bottom.row),
					hourIn(table.up, bottom.row) + 24,
					(after - bottom.half) / (2 * Math.PI - 2 * bottom.half),
				),
			);
		if (height < lowest)
			return midnight(
				between(
					hourIn(table.down, lowest),
					hourIn(table.up, lowest) + 24,
					after / (2 * Math.PI),
				),
			);
	}
	return hourIn(turn < 0 ? table.up : table.down, height);
}

/** ISO 6709 as zone.tab writes it: ±DDMM±DDDMM or ±DDMMSS±DDDMMSS. */
function placeOf(text: string): Place | null {
	const parts =
		/^([+-])(\d{2})(\d{2})(\d{2})?([+-])(\d{3})(\d{2})(\d{2})?$/.exec(text);
	if (!parts) return null;
	const [, ns, d1, m1, s1 = "0", ew, d2, m2, s2 = "0"] = parts;
	const degrees = (sign?: string, d?: string, m?: string, s?: string) =>
		(sign === "-" ? -1 : 1) * (Number(d) + Number(m) / 60 + Number(s) / 3600);
	return {
		latitude: degrees(ns, d1, m1, s1),
		longitude: degrees(ew, d2, m2, s2),
	};
}

const read = (path: string) => {
	try {
		return readFileSync(path);
	} catch {
		return null;
	}
};

/**
 * The main city of a time zone, from macOS's zone table. An alias the table doesn't list, such as US/Pacific, is the row whose zone
 * file has the same bytes. UTC, a fixed offset or an unknown name gets a place on the zone's meridian.
 */
export function placeOfZone(
	zone: string,
	offsetMinutes: number,
	folder = "/usr/share/zoneinfo",
): Place {
	const rows = (read(`${folder}/zone.tab`)?.toString("utf8") ?? "")
		.split("\n")
		.filter((line) => line && !line.startsWith("#"))
		.map((line) => line.split("\t"));
	const own = zone.includes("..") ? null : read(`${folder}/${zone}`);
	const row =
		rows.find(([, , name]) => name === zone) ??
		(own?.length
			? rows.find(
					([, , name]) => name && read(`${folder}/${name}`)?.equals(own),
				)
			: undefined);
	return (
		placeOf(row?.[1] ?? "") ?? { latitude: 35, longitude: offsetMinutes / 4 }
	);
}
