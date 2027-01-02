/**
 * Fleet draws the shell flat:
 * no margin around the window's edge and no rounded
 * cards, only the panels' own one-pixel lines between the sidebar, the open
 * screen and the right panel. They run to the window's top: the title bar's
 * parts share their grounds, with no line under it.
 */

/** The row under the title bar. */
export const FLEET_SHELL_ROW_CLASS = "flex min-h-0 flex-1";

/**
 * The left sidebar: ResizablePanel draws its right-hand line. Its ground is a
 * veil over the window's glass, or solid without it (globals.css).
 */
export const FLEET_SIDEBAR_PANEL_CLASS =
	"h-auto self-stretch bg-[var(--fleet-sidebar-ground)]";

/** The part of the title bar over the open sidebar. */
export const FLEET_SIDEBAR_HEAD_CLASS =
	"border-border border-r bg-[var(--fleet-sidebar-ground)]";

/** The narrow strip's resize handle keeps to its 4px margin, off the icons a press should open. */
export const FLEET_STRIP_HANDLE_CLASS =
	"[&>[role=separator]]:w-3 [&>[role=separator]]:after:left-0";
/** The sidebar's head over the narrow strip: its ground for the strip's 52px, then the open screen's. */
export const FLEET_STRIP_HEAD_CLASS =
	"bg-[linear-gradient(to_right,var(--fleet-sidebar-ground)_52px,var(--fleet-screen-ground)_52px)]";
/** Over a workspace, whose content runs to the window's top with no ground of the title bar's. */
export const FLEET_STRIP_CORNER_CLASS =
	"bg-[linear-gradient(to_right,var(--fleet-sidebar-ground)_52px,transparent_52px)]";

/** The outermost ground of a part of the open screen: solid, or a veil at Max translucency. */
export const FLEET_SCREEN_CLASS = "bg-[var(--fleet-screen-ground)]";

/** The open screen, or the frame a screen with its own panes draws on. */
export function fleetContentClass(isBare: boolean): string {
	return `relative flex min-h-0 min-w-0 flex-1 ${isBare ? "bg-[var(--fleet-frame-ground)]" : FLEET_SCREEN_CLASS}`;
}

/** A workspace's center pane area. */
export const FLEET_CENTER_CLASS = FLEET_SCREEN_CLASS;

/** The right panel: ResizablePanel draws its left-hand line. */
export const FLEET_RIGHT_AREA_CLASS = FLEET_SCREEN_CLASS;
