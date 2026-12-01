// katex 0.16 ships no type declarations and @types/katex is not installed, so type the one call we use.
// @ts-expect-error TS7016: no declaration file for katex
import katex from "katex";

type RenderOptions = {
  displayMode: boolean;
  throwOnError: boolean;
  strict: "ignore";
  macros: Record<string, string>;
};
const katexRender = katex as unknown as { renderToString: (tex: string, options: RenderOptions) => string };

/** Khan's color families. Each shade macro (\blue, \blueA … \blueE) uses the family's color. */
const COLOR_FAMILIES: Record<string, string> = {
  blue: "#11accd",
  green: "#1fab54",
  red: "#e84d39",
  gold: "#ffbe26",
  purple: "#9059ff",
  maroon: "#ca337c",
  teal: "#01a995",
  orange: "#ff7a1a",
  pink: "#ff5fa2",
  gray: "gray",
};
const SHADES = ["", "A", "B", "C", "D", "E"];

const MACROS: Record<string, string> = {
  "\\ensuremath": "#1",
  "\\lt": "<",
  "\\gt": ">",
  "\\degree": "^\\circ",
  "\\cdotp": "\\cdot",
};
for (const [family, color] of Object.entries(COLOR_FAMILIES)) {
  for (const shade of SHADES) {
    // In a macro body "#" introduces a parameter, so a literal hex "#" must be written "##".
    MACROS[`\\${family}${shade}`] = `\\textcolor{${color.replace("#", "##")}}{#1}`;
  }
}

/** Renders TeX to a KaTeX HTML string. Output is KaTeX markup, safe for innerHTML. */
export function renderTex(tex: string, display: boolean): string {
  // KaTeX mutates the macro table it is given, so hand it a fresh copy.
  // Khan writes unnumbered multi-line math as align; KaTeX numbers align rows, aligned does not.
  const unnumbered = tex.replace(/\\(begin|end)\{align\*?\}/g, "\\$1{aligned}");
  return katexRender.renderToString(unnumbered, {
    displayMode: display,
    throwOnError: false,
    strict: "ignore",
    macros: { ...MACROS },
  });
}
