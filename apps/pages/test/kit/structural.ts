/**
 * The structural check of ADR-161 decision 4 (D-230; hand-off 061): a built page's structure against the specification pack made from
 * the frozen prototype (`pack_v9.json`, found beside the product as `tools/prototype_spec/pack_v9.json`, as `trackerFile.ts` finds the
 * layout tracker: the product's own files never name the tree it is built in). What is compared is structure and words, never pixels or
 * colours: the landmarks and the one h1; the headings and their order (the page's regions are the sections its headings open); the
 * words of the page's actions; and the case tabs.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** One state of a screen in the pack, the part this check reads: at 1440 wide, its h1 count, its headings, its buttons and its tabs. */
export interface PackState {
  h1Count: number;
  headings: string[];
  buttons: string[];
  tabs: string[];
}

/** What a built page's document holds, as the pack's words say it. */
export interface Structure {
  landmarks: { main: number; banner: number; nav: number; contentinfo: number };
  h1: string[];
  /** The h2 and h3 of the page's main, in order. */
  headings: string[];
  actions: string[];
  tabs: string[];
}

export interface Finding {
  check: "landmarks" | "h1" | "headings" | "actions" | "tabs";
  ok: boolean;
  detail: string;
}

const here = dirname(fileURLToPath(import.meta.url));

/** The pack's file, or null when no folder beside the product holds one. */
export function packFile(): string | null {
  const named = process.env.OSPREY_SPEC_PACK;
  if (named) return existsSync(named) ? named : null;
  const root = join(here, "..", "..", "..", "..", "..");
  for (const sibling of readdirSync(root)) {
    const file = join(root, sibling, "tools", "prototype_spec", "pack_v9.json");
    if (sibling !== "node_modules" && existsSync(file)) return file;
  }
  return null;
}

interface RawState {
  "1440": { layout: { h1Count: number }; words: { headings: string[]; buttons: string[] }; controls: { kind: string; words: string }[] };
}

/** The state `key` of `screen` in the pack, or undefined where the pack has none. */
export function stateOf(pack: { screens: Record<string, Record<string, RawState>> }, screen: string, key: string = screen): PackState | undefined {
  const raw = pack.screens[screen]?.[key]?.["1440"];
  if (raw === undefined) return undefined;
  const tabs = raw.controls.filter((c) => c.kind === "tab").map((c) => c.words);
  return { h1Count: raw.layout.h1Count, headings: raw.words.headings, buttons: raw.words.buttons, tabs: Array.from(new Set(tabs)) };
}

/** The words, lower case, with every run of anything else one space: how this check says two headings or buttons are the same words. */
export const norm = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The same words, or one beginning with the other (a heading's tag, or a count after a tab's name, is not part of its name). */
const same = (a: string, b: string): boolean => {
  const x = norm(a);
  const y = norm(b);
  return x !== "" && y !== "" && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `));
};

const text = (el: Element): string => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** The frame's own parts, which the pack lists with every page and the page does not draw (the context row's search and Ask, the menu's hide). */
const FRAME_BUTTONS = new Set(["search", "ai ask ai", "hide"]);
/** The Load data menu's numbered headings, and its show button: the frame's, drawn on its pages. */
const isMenuHeading = (heading: string): boolean => /^\d+\s*[A-Z]/.test(heading);

export function structureOf(doc: Document): Structure {
  const main = doc.querySelector("main") ?? doc.body;
  return {
    landmarks: {
      main: doc.querySelectorAll("main, [role=main]").length,
      banner: doc.querySelectorAll("header, [role=banner]").length,
      nav: doc.querySelectorAll("nav, [role=navigation]").length,
      contentinfo: doc.querySelectorAll("footer, [role=contentinfo]").length,
    },
    h1: Array.from(doc.querySelectorAll("h1")).map(text),
    headings: Array.from(main.querySelectorAll("h2, h3")).map(text),
    actions: Array.from(doc.querySelectorAll("button, input[type=submit], [role=button], a")).map((el) => (el.tagName === "INPUT" ? ((el as unknown as { value: string }).value ?? "") : text(el))),
    tabs: Array.from(doc.querySelectorAll("[role=tab], .app-case-tabs a, .govuk-tabs a, .app-tabs a")).map(text),
  };
}

/** The page's structure against the pack's state: one finding per check. */
export function compare(pack: PackState, page: Structure): Finding[] {
  const found: Finding[] = [];
  const lm = page.landmarks;
  const missing = (["main", "banner", "nav", "contentinfo"] as const).filter((k) => (k === "main" ? lm.main !== 1 : lm[k] < 1));
  found.push({ check: "landmarks", ok: missing.length === 0, detail: missing.length === 0 ? "one main, a banner, navigation and a footer" : `the page has not one main, or lacks: ${missing.join(", ")}` });

  const packH1 = pack.headings.filter((h) => h.startsWith("h1 ")).map((h) => h.slice(3));
  const h1Ok = page.h1.length === pack.h1Count && (packH1.length === 0 || page.h1.some((h) => packH1.some((p) => same(h, p))));
  found.push({ check: "h1", ok: h1Ok, detail: h1Ok ? `"${page.h1[0] ?? ""}"` : `v9 has ${pack.h1Count} h1 "${packH1.join(" / ")}"; the page has ${page.h1.length}: "${page.h1.join(" / ")}"` });

  const wanted = pack.headings.filter((h) => /^h[23] /.test(h)).map((h) => h.slice(3)).filter((h) => norm(h) !== "" && !isMenuHeading(h));
  let at = 0;
  const lacking: string[] = [];
  for (const heading of wanted) {
    const next = page.headings.findIndex((h, i) => i >= at && same(h, heading));
    if (next === -1) lacking.push(heading);
    else at = next + 1;
  }
  found.push({ check: "headings", ok: lacking.length === 0, detail: lacking.length === 0 ? `${wanted.length} in v9's order` : `not in v9's order or missing: ${lacking.map((h) => `"${h}"`).join(", ")}` });

  // An action is its exact words (a shorter name is not the same action). v9's icon-only controls (no words) and its data (a button
  // that is one of the prototype's own rows, over 60 characters) are not words to hold a page to.
  const wantedActions = pack.buttons.filter((b) => norm(b) !== "" && b.length <= 60 && !FRAME_BUTTONS.has(norm(b)) && !/^show \d+ more|^show the /i.test(b));
  const lackingActions = wantedActions.filter((b) => !page.actions.some((a) => norm(a) === norm(b)));
  found.push({ check: "actions", ok: lackingActions.length === 0, detail: lackingActions.length === 0 ? (wantedActions.length === 0 ? "v9 draws none beyond the frame's" : `${wantedActions.map((b) => `"${b}"`).join(", ")}`) : `v9's ${lackingActions.map((b) => `"${b}"`).join(", ")} not on the page` });

  const lackingTabs = pack.tabs.filter((t) => !page.tabs.some((p) => same(p, t.replace(/\(\d+\)/g, ""))));
  found.push({ check: "tabs", ok: lackingTabs.length === 0, detail: lackingTabs.length === 0 ? (pack.tabs.length === 0 ? "v9 draws none" : `${pack.tabs.length} tabs`) : `v9's tabs ${lackingTabs.map((t) => `"${t}"`).join(", ")} not on the page` });
  return found;
}

export const readPack = (file: string): { screens: Record<string, Record<string, RawState>> } => JSON.parse(readFileSync(file, "utf8")) as { screens: Record<string, Record<string, RawState>> };
