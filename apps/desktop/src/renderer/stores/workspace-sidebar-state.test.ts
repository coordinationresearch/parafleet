import { beforeEach, describe, expect, test } from "bun:test";
import { useWorkspaceSidebarStore } from "./workspace-sidebar-state";

const store = useWorkspaceSidebarStore;
const form = () => {
	const { isCollapsed, narrowAs, width } = store.getState();
	return isCollapsed() ? narrowAs : width;
};

beforeEach(() => store.setState(store.getInitialState()));

describe("narrowing the sidebar", () => {
	test("one drag goes from wide to the strip to nothing, and back", () => {
		const { setWidth } = store.getState();
		const forms = [300, 180, 119, 40, 26, 25, 0, 30, 119, 120].map((width) => {
			setWidth(width);
			return form();
		});
		expect(forms).toEqual([
			300,
			225,
			"strip",
			"strip",
			"strip",
			"hidden",
			"hidden",
			"strip",
			"strip",
			225,
		]);
	});

	test("⌘B hides it until the user has dragged it to the strip", () => {
		const { toggleCollapsed, setWidth } = store.getState();
		toggleCollapsed();
		expect(form()).toBe("hidden");
		toggleCollapsed();
		expect(form()).toBe(280);
		setWidth(52);
		toggleCollapsed();
		expect(form()).toBe(280);
		toggleCollapsed();
		expect(form()).toBe("strip");
	});

	test("is saved, and a sidebar saved hidden before there was a strip stays hidden", async () => {
		const { name = "", version } = store.persist.getOptions();
		store.getState().setWidth(52);
		const saved = JSON.parse(localStorage.getItem(name) ?? "{}");
		expect(saved.state.narrowAs).toBe("strip");
		store.setState(store.getInitialState());
		localStorage.setItem(
			name,
			JSON.stringify({ state: { width: 52 }, version }),
		);
		await store.persist.rehydrate();
		expect(form()).toBe("hidden");
	});
});
