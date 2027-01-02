import { useState } from "react";
import { useWorkspaceSidebarStore } from "renderer/stores/workspace-sidebar-state";

/**
 * Whether the sidebar is its narrow strip of icons. A hidden one stays as it was,
 * so the strip slides away as the strip, and the wide sidebar as itself.
 */
export function useSidebarStrip(): boolean {
	const form = useWorkspaceSidebarStore((state) =>
		state.isCollapsed() ? state.narrowAs : "wide",
	);
	const [isStrip, setIsStrip] = useState(form === "strip");
	const next = form === "hidden" ? isStrip : form === "strip";
	if (next !== isStrip) setIsStrip(next);
	return next;
}
