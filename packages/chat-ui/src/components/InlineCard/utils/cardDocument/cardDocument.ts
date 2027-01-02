import { previewDocument } from "../../../HtmlPreview";

export type CardTheme = {
	scheme: "dark" | "light";
	/** The chat's own text color and font, as CSS values. */
	text: string;
	font: string;
};

const INKS = {
	dark: { green: "#34d399", amber: "#fbbf24", red: "#f87171", blue: "#38bdf8" },
	light: {
		green: "#047857",
		amber: "#b45309",
		red: "#b91c1c",
		blue: "#0369a1",
	},
};

/**
 * The classes an agent writes a card with, so it spends words on content.
 * Fleet's phone app has the same sheet in InlineCardPage.swift: change both.
 */
const KIT = `*{box-sizing:border-box}
html,body{margin:0;background:transparent}
body{font:14px/1.5 var(--font);color:var(--text);overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
h1,h2,h3,p,ul,ol{margin:0}h1,h2,h3{font-size:14px;font-weight:600}
.green{--tone:var(--green)}.amber{--tone:var(--amber)}.red{--tone:var(--red)}.blue{--tone:var(--blue)}
.quiet{color:var(--quiet)}.tone{color:var(--tone)}
.stack{display:grid;gap:8px}.grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(132px,1fr))}
.card{padding:12px 14px;border-radius:18px;border:1px solid var(--line);background:var(--fill)}
.card[class*=" "]:is(.green,.amber,.red,.blue){border-color:color-mix(in srgb,var(--tone) 28%,transparent);background:color-mix(in srgb,var(--tone) 11%,transparent)}
.stat b{display:block;font-size:24px;line-height:1.25;font-weight:600;font-variant-numeric:tabular-nums;color:var(--tone,var(--text))}
.stat span{display:block;font-size:12px;color:var(--quiet)}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0}.card>.row:first-child{padding-top:0}.card>.row:last-child{padding-bottom:0}
.pill{display:inline-block;flex-shrink:0;padding:1px 9px;border-radius:99px;font-size:12px;font-weight:500;color:var(--tone,var(--text));background:color-mix(in srgb,var(--tone,var(--text)) 14%,transparent)}
.bar{flex:1;height:8px;min-width:60px;border-radius:99px;background:var(--line);overflow:hidden}
.bar i{display:block;height:100%;border-radius:99px;background:var(--tone,var(--blue))}
svg{display:block;max-width:100%}svg text{fill:currentColor;font:12px var(--font)}`;

/** A value from the app's theme, with nothing that could end the style tag or its rule. */
const safe = (value: string) => value.replace(/[<>{};]/g, "");

/** A `card` fence as a page: the chat's colors and font, the kit, and nothing behind it. */
export function cardDocument(html: string, theme: CardTheme): string {
	const inks = Object.entries(INKS[theme.scheme])
		.map(([name, color]) => `--${name}:${color}`)
		.join(";");
	const line = "color-mix(in srgb,var(--text) 12%,transparent)";
	const fill = "color-mix(in srgb,var(--text) 4%,transparent)";
	const quiet = "color-mix(in srgb,var(--text) 65%,transparent)";
	return previewDocument(
		`<style>:root{color-scheme:${theme.scheme};--text:${safe(theme.text)};--font:${safe(theme.font)};--line:${line};--fill:${fill};--quiet:${quiet};${inks}}
${KIT}</style>${html}`,
	);
}
