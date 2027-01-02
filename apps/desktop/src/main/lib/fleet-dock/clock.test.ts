import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { artHour, placeOfZone } from "./clock";

const sun = JSON.parse(
	readFileSync(
		path.join(import.meta.dirname, "../../../resources/fleet-dock/day.json"),
		"utf8",
	),
).clock.sun;
const NEW_YORK = { latitude: 40.7, longitude: -74 };
const at = (iso: string, place = NEW_YORK) =>
	artHour(Date.parse(iso), place, sun);
const MINUTE = 60_000;

describe("the artwork's hour", () => {
	test("follows the sun where the Mac is", () => {
		// Sunrise in New York on January 1 is 7:20, sunset 16:39 and noon 11:59.
		expect(at("2027-01-01T07:20:00-05:00")).toBeCloseTo(6.2, 0);
		expect(at("2027-01-01T16:39:00-05:00")).toBeCloseTo(19.1, 0);
		expect(at("2027-01-01T11:59:00-05:00")).toBeCloseTo(12.7, 0);
		const night = at("2027-01-01T23:59:00-05:00");
		expect(Math.min(night, 24 - night)).toBeLessThan(1.5);
	});

	test("runs forward without a jump, all year and far north", () => {
		for (const latitude of [-45, 0, 21, 40.7, 52, 58])
			for (const day of ["2027-01-01", "2027-03-21", "2027-06-21"]) {
				const start = Date.parse(`${day}T00:00:00Z`);
				const place = { latitude, longitude: 10 };
				let before = artHour(start, place, sun);
				for (let minute = 5; minute <= 1440; minute += 5) {
					const hour = artHour(start + minute * MINUTE, place, sun);
					const step = (((hour - before) % 24) + 24) % 24;
					// A short summer night runs its hours quicker than the clock.
					expect(step).toBeLessThan(0.6);
					before = hour;
				}
			}
	});

	test("has an hour where the sun never rises or never sets", () => {
		for (const day of ["2027-01-01", "2027-06-21"])
			for (let hour = 0; hour < 24; hour++) {
				const shown = at(`${day}T${String(hour).padStart(2, "0")}:00:00Z`, {
					latitude: 78,
					longitude: 15,
				});
				expect(shown >= 0 && shown < 24).toBe(true);
			}
	});
});

describe("the place of a time zone", () => {
	test("is its main city, for an alias too, and the meridian for no city", () => {
		const york = placeOfZone("America/New_York", -300);
		expect(york.latitude).toBeCloseTo(40.7, 1);
		expect(york.longitude).toBeCloseTo(-74, 1);
		expect(placeOfZone("US/Pacific", -480)).toEqual(
			placeOfZone("America/Los_Angeles", -480),
		);
		expect(placeOfZone("UTC", 0)).toEqual({ latitude: 35, longitude: 0 });
		expect(placeOfZone("../secret", 330)).toEqual({
			latitude: 35,
			longitude: 82.5,
		});
	});
});
