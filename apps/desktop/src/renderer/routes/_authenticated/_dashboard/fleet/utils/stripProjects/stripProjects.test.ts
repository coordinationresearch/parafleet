import { expect, test } from "bun:test";
import { FLEET_INACTIVE } from "../projectTiers";
import { stripProjects } from "./stripProjects";

const projects = [
	{ id: "core", groupId: null },
	{ id: "site", groupId: "work" },
	{ id: "old", groupId: FLEET_INACTIVE },
];
const shown = (...folded: (string | null)[]) =>
	stripProjects(projects, new Set(folded)).map(({ id }) => id);

test("the strip has the projects the wide sidebar shows", () => {
	expect(shown()).toEqual(["core", "site", "old"]);
	expect(shown(FLEET_INACTIVE)).toEqual(["core", "site"]);
	expect(shown("work", FLEET_INACTIVE)).toEqual(["core"]);
	expect(shown(null)).toEqual(["site", "old"]);
});
