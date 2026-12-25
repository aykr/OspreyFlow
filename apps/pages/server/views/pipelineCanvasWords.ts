/**
 * The pipeline canvas drawn by the server, on the GOV.UK tree (slice IS4g1; ADR-140 Amendment 23 points 1, 2 and 9;
 * `spec/09_INGEST_STUDIO.md` §1.5, item 2; Scenario PC). The layout is `glass-shared`'s `canvasLayout` (React's `pipelineLayout`,
 * ported, with the owner's folding and target columns); this file turns it into plain SVG geometry and words, for
 * `views/studio/pipeline-canvas.njk`. Nothing here is a page or a call.
 *
 * **The drawing is the pointer's way; IS4a's list beside it is the keyboard's.** Each box is an SVG link to the box's drawer (the
 * same address as the list's link), holding a title of its kind and name, with `tabindex="-1"` so that it adds no tab stop the list
 * does not have. Each line is a path with an arrowhead, said once in the figure's own words ("Orders feeds Orders with
 * suppliers."), which a screen reader reads and the eye does not need. Colours come from the stylesheet's classes alone, and so
 * from the design tokens; position is the only thing an attribute sets (the CSP refuses an inline style).
 *
 * **Never a part of it** (rule 2): a pipeline of more than `MAX_BOXES` boxes is not drawn, and the page says so; the list shows it
 * whole.
 *
 * **In the editor** (slice IS4g2a; `edit` given) the canvas draws the working copy, and each box names the editor's own buttons
 * that open and remove it (`data-open`, `data-remove`: the values of the list's and the drawer's buttons), which
 * `modules/pipeline-canvas.ts` presses; its link goes to the box's entry in the editor's list (`#edit-<slug>`), because a link to
 * the read-only drawer would leave the working copy behind. The module's words are written here, into the figure's data
 * (`CANVAS_EDIT_WORDS`), so the words stay the server's.
 */
import { CANVAS_ZOOM_WORDS } from "./canvasZoomWords.js";
import { pipelineCanvas } from "@ospreyflow/glass-shared";

import { KIND_NAMES } from "./datasetMapWords.js";

const { canvasLayout } = pipelineCanvas;

/** The most boxes the canvas draws: measured in IS4g1's report (60 boxes drawn by the server well inside the page's time). */
export const MAX_BOXES = 60;

export const CANVAS_WORDS = {
  ...CANVAS_ZOOM_WORDS,
  // A box's columns (batch 1, slice 10).
  moreColumns: (n: number) => `and ${n} more ${n === 1 ? "column" : "columns"}`,
  hasColumns: (box: string, columns: readonly string[]) => `${box} has the columns ${columns.join(", ")}.`,
  caption: "The pipeline, drawn left to right: each box is a source, a step, an item, a link or the load; each line joins a box to one it feeds. Each box opens its drawer. The list of steps below says the same.",
  tooLarge: `This pipeline has more than ${MAX_BOXES} boxes, so it is not drawn: the list of its steps below shows it whole.`,
  expert: "Expert step",
  itemKind: "Item",
  linkKind: "Link",
  loadsInto: (dataset: string) => `Loads into ${dataset}`,
  /** UX-4 (the owner, 16 December): a target names what it writes, the entity and link types, not the dataset's (cut-off) name. The dataset is in the tooltip. */
  loads: (types: string[]) => `Loads ${types.join(", ")}`,
  loadsIntoTitle: (types: string[], dataset: string) => `Loads ${types.join(", ")} into ${dataset}`,
  // The rows of the prototype's boxes (izi 069).
  matchOn: (column: string) => `match on ${column}`,
  noMatch: "always created",
  fromTo: (from: string, to: string) => `from ${from || "?"} to ${to || "?"}`,
  leftInput: (kind: string) => `${kind}, left input`,
  rightInput: (kind: string) => `${kind}, right input`,
  feeds: (from: string, to: string) => `${from} feeds ${to}.`,
  writesNothing: "This pipeline writes nothing yet.",
  linesHeading: "What each line joins",
  // An item whose choice is not made yet (slice IS4g2c): the drawing says so, in its box and its title.
  chooseShort: "Choose its match",
  choose: "Choose: use it, or create; use it only; create",
  // v9.2 (hand-off 097 point 3; D-288): a box folds to its title and one line, by the button in its title.
  foldBox: "Fold this box",
  unfoldBox: "Unfold this box",
  /** A folded source: its columns and the lines out of it ("5 columns · 3 joined"). */
  columnsJoined: (columns: number, joined: number) => `${columns} columns · ${joined} joined`,
  /** A folded source whose columns the person's reads did not give: the lines out of it alone, no count it does not know. */
  joinedOnly: (joined: number) => `${joined} joined`,
  /** A folded transformation ("in → out") or link ("from → to"). */
  flow: (from: string, to: string) => `${from} → ${to}`,
  notJoined: "not joined",
  unknownEnd: "?",
} as const;

/** "a Filter", "an Order total": the noun with its article, for the words that name what is added. */
export const withArticle = (noun: string): string => `${/^[AEIO]/i.test(noun) ? "an" : "a"} ${noun}`;

/** The editing module's words (slice IS4g2a), written into the figure's data for `modules/pipeline-canvas.ts` to read. */
export const CANVAS_EDIT_WORDS = {
  palette: "Add to the pipeline",
  paletteHint: "Drag onto the canvas, or press to add. Point at an item to read about it.",
  addsReading: "Adds {what} reading {box}",
  addsNothing: "Adds {what} reading nothing yet: choose a box on the canvas first",
  addsAlone: "Adds {what}",
  cannotRemove: "{box} cannot be removed here: open its drawer to see why.",
  canvasHint:
    "Arrow keys choose a box, Enter opens its drawer, Delete removes it, and L says each line into it. To join: J on a box holds its output (J again, the next column's), the arrow keys go to the box that should read it, and Enter joins them (R for a Join's right side). K on an item and Enter on another item links them. Escape lets go. By pointer, drag from one dot to another.",
  // The dots (slice IS4g2b).
  dotOut: "Output of {box}",
  dotOutColumn: "Output of {box}, column {column}",
  dotIn: "Input of {box}",
  dotLeft: "Left input of {box}",
  dotRight: "Right input of {box}",
  heldOut: "{dot} chosen: now choose an input, or press Escape.",
  // izi 072: a column's dot held: the line goes to a step or an item and carries the column.
  heldColumn: "{dot}, chosen: now choose a step or an item, or press Escape.",
  heldIn: "{dot} chosen: now choose an output, or press Escape.",
  letGo: "{dot} let go: nothing was joined.",
  lineOf: "Line {n} of {count} into {box}, from {from}. Press L for the next, Delete to remove it, or Escape.",
  noLines: "No line into {box} can be removed here.",
  // The items' link dots (slice IS4g2c).
  dotLink: "Link dot of {box}",
  heldLink: "{dot} chosen: now choose another item's link dot, or press Escape.",
  noLinkType: "No ontology edge type connects these two entity types.",
  // izi 064: a transformation needs a box to read; a box with no dot for what was asked.
  dropNeedsBox: "A transformation reads a box. Drop it on the box it should read, or choose a box first and press the item.",
  noDotHere: "{box} has no dot for that here.",
  // The palette's four groups (batch 1, slice 9; the design's §5.4): each folds, and counts what it holds.
  groupSources: "Sources",
  groupSteps: "Transformations",
  groupItems: "Domain model: items",
  groupLinks: "Domain model: links",
  groupCount: "{group} ({n})",
  // sol2 017: a section shows five items, then offers the rest.
  showAll: "Show all {n}",
  showFewer: "Show fewer",
} as const;

/** What each transformation is, for its tooltip in the palette (batch 1, slice 9; the design's §8 question 10). */
export const STEP_TIPS: Record<string, string> = {
  lookup: "Lookup: adds columns from one of the dataset's reference lists, matched on a column you choose.",
  join: "Join: joins the rows of two boxes on a declared key on each side.",
  filter: "Filter: keeps the rows that pass every test you set, and says how many of how many it kept.",
  derive: "Derive: makes a new column from others, by an operation you choose.",
  union: "Union: puts the rows of two boxes one after the other.",
  dedupe: "Dedupe: keeps one row for each value of the columns you choose.",
  fuzzy_match: "Fuzzy match: finds rows that probably mean the same thing. What it finds is inferred until a person confirms it.",
  sql: "SQL transform: a SELECT over the boxes it reads, checked and run in a sandbox.",
};
export const SOURCE_TIP = (name: string): string => `${name}: a source registered for this dataset, with its own marking. Its rows feed the steps that read it.`;
export const ITEM_TIP = (type: string, klass: string): string => `An item of the domain model: ${type}, a kind of ${klass}.`;
export const LINK_TIP = "A link between two items, of a type the domain model allows between them.";

/** The editor's mode of the canvas: whether the person may change expert steps (the drawer offers Remove to a holder alone). */
export interface CanvasEditing {
  expertRight: boolean;
  /** The boxes folded to their title row (D-254, p50), by key; open unless named here. */
  collapsed?: ReadonlySet<string>;
  /** The noun with its article for each value of the Add form (`step:filter` -> "a Filter"), for the palette's words. */
  named: Record<string, string>;
  /** The box to give the focus once the page is drawn, after a change. */
  focus: string | null;
  /** What each value of the Add form is, for its tooltip in the palette (batch 1, slice 9). */
  tips?: Record<string, string>;
  /** Each step's lines as its drawer lists them, by the box each comes from (slice IS4g2b): the lines Remove this line takes. */
  inputs: Record<string, string[]>;
  /** Each box's columns as the person may read them (batch 1, slice 10): a source's sample or profile, a Join's output. */
  columns?: Record<string, string[]>;
  /** The link types the domain model allows from one item to another, by `<from ref>|<to ref>` (slice IS4g2c). */
  linkTypes: Record<string, string[]>;
}

/** A box's size and the space between columns and rows, in the drawing's own units (one unit a CSS pixel). */
// izi 069: the prototype's box: a title row, then rows (a column, a note), each box as tall as its rows need. v9.2 (hand-off 097 point 3;
// D-288) made it tighter: a box 170 wide, rows of 20, gaps of 8 between the boxes of a column (the space between columns stays 40, room
// for a line and its arrowhead).
const BOX_W = 170;
const COL_W = 210;
const PAD = 12;
/** The title row's height; an input or output dot sits at its middle (`modules/pipeline-canvas.ts` reads the same two numbers). */
const HEAD_H_ONE = 30;
/** sol2 017: a title that needs two lines (14 px bold, about 20 characters to a line inside the box) makes that box's title row this tall. */
const HEAD_H_TWO = 46;
// 17 in the editor, where the title row keeps room at its right for the box's fold button (v9.2); 20 elsewhere.
const TITLE_CHARS = 20;
const TITLE_CHARS_FOLDING = 17;
const ROW = 20;
const BOTTOM = 8;
const GAP_Y = 8;
/** v9.2's fold button, square, at the right of the title row. */
const FOLD_SIZE = 20;

export interface DrawnBox {
  key: string;
  /** The box's key as an HTML id's tail (`box-<slug>`). */
  slug: string;
  href: string;
  title: string;
  /** One or two lines of words drawn inside the box, each short enough to fit. */
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  classes: string;
  /** In the editor, the value of the list's button that opens this box's drawer; and of the button that removes it, if any. */
  open: string | null;
  remove: string | null;
  /** In the editor, a step that reads two boxes, each on its own side (a Join, a fuzzy match): its input dots are two. */
  sides: boolean;
  /** Folded to its title row (D-254, p50): no notes or columns are drawn, and its lines meet the title. */
  collapsed: boolean;
  /** v9.2 (hand-off 097): a folded box's one line under its title, in v9.2's words for its kind; `null` when open. */
  summary: { text: string; y: number } | null;
  /** v9.2: in the editor, the button in the title row that folds or unfolds the box (posting `toggle:<key>`); none on the load. */
  fold: { x: number; y: number; size: number; expanded: boolean; label: string } | null;
  /** The title row: the box's name (an item's "ref: Type"), its baseline, and the rule under it (izi 069). */
  head: string;
  /** This box's title row: 30, or 46 when its title is two lines (an input or output dot sits at its middle). */
  headH: number;
  /** The title as one or two lines (the second ends in an ellipsis when the name is longer still); the whole name is in `title`. */
  headLines: string[];
  headY: number;
  ruleY: number;
  /** The rows under the title that are not columns: what the box is, an item's match, a link's ends (izi 069). */
  notes: { text: string; y: number }[];
  /** The box's columns, each drawn on a row of its own with its dot on the right edge (a source's; a Join's output has no dots); "and n more columns" past the eighth. */
  columns: { text: string; y: number; cy: number; dot: boolean }[];
}
export interface DrawnLine {
  from: string;
  to: string;
  d: string;
  head: string;
  /** In the editor, the value of the drawer's Remove this line for this line, if it is one a drawer lists. */
  unline: string | null;
}
export interface CanvasView {
  width: number;
  height: number;
  boxes: DrawnBox[];
  lines: DrawnLine[];
  said: string[];
  /** The finish rule's words, drawn where the items would stand, when the pipeline writes nothing. */
  warning: { x: number; y: number; text: string } | null;
  /** In the editor: the module's words (JSON) and the box to focus. */
  editing: { words: string; focus: string | null } | null;
}

const STAGING_KINDS = new Set(["lookup", "join", "filter", "derive", "union", "dedupe", "sql", "fuzzy_match"]);
const EXPERT_KINDS = new Set(["sql", "fuzzy_match"]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const clip = (s: string, n: number): string => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
/** A name in one or two lines of at most `n` characters, broken at a space, underscore, dot or hyphen where there is one; the second ends in an ellipsis if more is left. */
export function wrapTwo(s: string, n: number): string[] {
  if (s.length <= n) return [s];
  const at = Math.max(s.lastIndexOf(" ", n), s.lastIndexOf("_", n - 1), s.lastIndexOf(".", n - 1), s.lastIndexOf("-", n - 1));
  const cut = at >= Math.floor(n / 2) ? at + (s[at] === " " ? 0 : 1) : n;
  return [s.slice(0, cut).trimEnd(), clip(s.slice(cut).trimStart(), n)];
}
/** The most columns a box lists (batch 1, slice 10); past it, how many more is said, never cut silently (rule 2). */
const MAX_COLUMNS = 8;

/**
 * The canvas of one pipeline as its own read answered it (`body`), or `"tooLarge"`, or `null` for one with nothing to draw.
 * `here` is the pipeline's page; `chosen` the drawer the address opens, if any, which is outlined.
 */
/**
 * The prototype's readiness line under Finish (dfl 006; s:mappings:4), from the canvas as drawn, no read of its own: the targets are the
 * item and link boxes; an item is joined when a line comes into it, a link when lines come into it from both its items.
 */
export function readinessOf(canvas: { boxes: readonly Pick<DrawnBox, "key">[]; lines: readonly Pick<DrawnLine, "to">[] }): string {
  const into = (key: string): number => canvas.lines.filter((l) => l.to === key).length;
  const items = canvas.boxes.filter((b) => b.key.startsWith("item:"));
  const links = canvas.boxes.filter((b) => b.key.startsWith("link:"));
  if (items.length + links.length === 0) return "Not ready: a pipeline must end in at least one target item or link.";
  const loose = items.filter((b) => into(b.key) === 0).length + links.filter((b) => into(b.key) < 2).length;
  if (loose > 0) return `Not ready: ${loose} target${loose === 1 ? " is" : "s are"} not joined yet.`;
  const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
  return `Ready: ends in ${plural(items.length, "item")} and ${plural(links.length, "link")}.`;
}

export function canvasOf(body: Record<string, unknown>, at: { here: string; datasetName: string; chosen: string | null; edit?: CanvasEditing }): CanvasView | "tooLarge" | null {
  const graph = isObject(body["pipeline"]) ? body["pipeline"] : {};
  const nodes = (Array.isArray(graph["nodes"]) ? graph["nodes"] : []).filter(isObject);
  const edges = (Array.isArray(graph["edges"]) ? graph["edges"] : []).filter(isObject);
  const t = isObject(body["row_template"]) ? body["row_template"] : null;
  const entities = (t !== null && Array.isArray(t["entities"]) ? t["entities"] : []).filter(isObject);
  const links = (t !== null && Array.isArray(t["edges"]) ? t["edges"] : []).filter(isObject);
  const ends = (l: Record<string, unknown>): { to: string; head: string } => ({ to: text(l["to"]), head: text((l as { from?: unknown }).from) });
  const layout = canvasLayout(
    { nodes: nodes.map((n) => ({ id: text(n["id"]), kind: text(n["kind"]) })), edges: edges.map((e) => ({ source: text(e["source"]), target: text(e["target"]) })) },
    t === null ? null : { entities: entities.map((e) => ({ ref: text(e["ref"]) })), edges: links.map((l) => ({ from: ends(l).head, to: ends(l).to })) },
  );
  if (layout.boxes.length === 0) return null;
  if (layout.boxes.length > MAX_BOXES) return "tooLarge";
  const byId = new Map(nodes.map((n) => [text(n["id"]), n]));
  const typeOf = new Map(entities.map((e) => [text(e["ref"]), text(e["type"])]));
  // What the pipeline writes: each entity type once, then each link type once, in the template's order (UX-4).
  const writes = [...new Set([...entities.map((e) => text(e["type"])), ...links.map((l) => text(l["type"]))].filter((x) => x !== ""))];
  const name = (key: string): string => {
    const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    if (kind === "item") return typeOf.get(text(entities[Number(id) - 1]?.["ref"])) ?? "";
    if (kind === "link") return text(links[Number(id) - 1]?.["type"]);
    if (kind === "end") return writes.length > 0 ? CANVAS_WORDS.loads(writes) : CANVAS_WORDS.loadsInto(at.datasetName);
    return text(byId.get(id)?.["label"]) || id;
  };
  // dfl 028 (trial 99): a name two boxes share is numbered in the drawing's order ("Loads into Wing visits (1)", "(2)"), so each
  // line is said once and names the boxes it joins; a name one box has is left as it is.
  const named: string[] = layout.boxes.map((b: { key: string }) => name(b.key));
  const shared = new Map<string, number>();
  for (const x of named) shared.set(x, (shared.get(x) ?? 0) + 1);
  const seen = new Map<string, number>();
  const ownName = new Map<string, string>(
    layout.boxes.map((b: { key: string }, i: number): [string, string] => {
      const x = named[i] as string;
      if ((shared.get(x) ?? 0) < 2) return [b.key, x];
      seen.set(x, (seen.get(x) ?? 0) + 1);
      return [b.key, `${x} (${seen.get(x) ?? 1})`];
    }),
  );
  const writesNothing = entities.length === 0 && links.length === 0;
  const columnsOf = (b: { kind: string; id: string }): string[] => (b.kind === "step" ? (at.edit?.columns?.[b.id] ?? []) : []);
  // izi 069: each box is as tall as its rows (the prototype's), and a row of boxes as tall as its tallest, so the rows stay a grid.
  const nodeKindOf = (b: { kind: string; id: string }): string => (b.kind === "step" || b.kind === "end" ? text(byId.get(b.id)?.["kind"]) : b.kind);
  const sidesOf = (b: { kind: string; id: string }): boolean => at.edit !== undefined && b.kind === "step" && (nodeKindOf(b) === "join" || nodeKindOf(b) === "fuzzy_match");
  const kindNameOf = (b: { kind: string; id: string }): string => {
    const nk = nodeKindOf(b);
    return b.kind === "item" ? CANVAS_WORDS.itemKind : b.kind === "link" ? CANVAS_WORDS.linkKind : Object.hasOwn(KIND_NAMES, nk) ? (KIND_NAMES[nk] as string) : nk;
  };
  const shownColumns = (b: { kind: string; id: string }): number => {
    const n = columnsOf(b).length;
    return n > MAX_COLUMNS ? MAX_COLUMNS + 1 : n;
  };
  /** The rows under the title: notes first (what it is; an item's match; a link's ends), then the columns. */
  const noteCount = (b: { kind: string; id: string }): number => (b.kind === "end" ? 0 : b.kind === "step" && nodeKindOf(b) === "source" ? (shownColumns(b) === 0 ? 1 : 0) : sidesOf(b) ? 2 : 1);
  const keyOf = (b: { kind: string; id: string; key: string }): string => (b.kind === "item" ? `item:${entities.findIndex((e) => text(e["ref"]) === b.id) + 1}` : b.key);
  const foldedOf = (b: { kind: string; id: string; key: string }): boolean => at.edit?.collapsed?.has(keyOf(b)) === true;
  const heightOf = (b: { kind: string; id: string; key: string }): number => {
    if (foldedOf(b)) return headHOf(b) + ROW;
    const rows = noteCount(b) + shownColumns(b);
    return headHOf(b) + (rows > 0 ? rows * ROW + BOTTOM : 12);
  };
  const headTextOf = (b: { kind: string; id: string; key: string }): string => {
    const item = b.kind === "item" ? entities.find((e) => text(e["ref"]) === b.id) : undefined;
    return b.kind === "item" && item !== undefined ? `${text(item["ref"])}: ${name(b.key)}` : name(b.key);
  };
  const titleChars = at.edit === undefined ? TITLE_CHARS : TITLE_CHARS_FOLDING;
  const headHOf = (b: { kind: string; id: string; key: string }): number => (wrapTwo(headTextOf(b), titleChars).length > 1 ? HEAD_H_TWO : HEAD_H_ONE);
  const rowHeight = new Map<number, number>();
  for (const b of layout.boxes) rowHeight.set(b.row, Math.max(rowHeight.get(b.row) ?? 0, heightOf(b)));
  const rowTop = (row: number): number => {
    let y = PAD;
    for (let r = 0; r < row; r += 1) y += (rowHeight.get(r) ?? 0) + GAP_Y;
    return y;
  };
  const extra = writesNothing ? 1 : 0;
  const columns = layout.columns + extra;
  const shift = (column: number, kind: string): number => (writesNothing && kind === "end" ? column + 1 : column);
  // v9.2's one line for a folded box, from the drawing's own lines (no read of its own): what feeds it and what it feeds.
  const linesInto = (key: string): string[] => layout.lines.filter((l: { to: string }) => l.to === key).map((l: { from: string }) => ownName.get(l.from) ?? name(l.from));
  const linesOutOf = (key: string): string[] => layout.lines.filter((l: { from: string }) => l.from === key).map((l: { to: string }) => ownName.get(l.to) ?? name(l.to));
  const orNot = (names: string[]): string => (names.length > 0 ? names.join(" + ") : CANVAS_WORDS.notJoined);
  const summaryOf = (b: { kind: string; id: string; key: string }, notes: string[]): string => {
    if (b.kind === "item") return notes[0] ?? "";
    if (b.kind === "link") {
      const l = links[Number(b.id) - 1];
      const end = (ref: string): string => (ref === "" ? CANVAS_WORDS.unknownEnd : (typeOf.get(ref) ?? ref));
      return CANVAS_WORDS.flow(end(l === undefined ? "" : ends(l).head), end(l === undefined ? "" : ends(l).to));
    }
    if (nodeKindOf(b) === "source") {
      const read = at.edit?.columns?.[b.id];
      return read === undefined ? CANVAS_WORDS.joinedOnly(linesOutOf(b.key).length) : CANVAS_WORDS.columnsJoined(read.length, linesOutOf(b.key).length);
    }
    return CANVAS_WORDS.flow(orNot(linesInto(b.key)), orNot(linesOutOf(b.key)));
  };
  const boxes: DrawnBox[] = layout.boxes.map((b) => {
    const nodeKind = nodeKindOf(b);
    const kindName = kindNameOf(b);
    const label = ownName.get(b.key) ?? name(b.key);
    const item = b.kind === "item" ? entities.find((e) => text(e["ref"]) === b.id) : undefined;
    // An item whose choice is not made yet is drawn saying so: the choice is the person's (Amendment 23 point 5).
    const unchosen = item !== undefined && !["reference", "reference_only", "create"].includes(text(item["on_match"]));
    const linkAt = b.kind === "link" ? links[Number(b.id) - 1] : undefined;
    const title =
      b.kind === "link" && linkAt !== undefined
        ? `${kindName}: ${label}, ${typeOf.get(ends(linkAt).head) ?? ends(linkAt).head} to ${typeOf.get(ends(linkAt).to) ?? ends(linkAt).to}`
        : b.kind === "end"
          ? writes.length > 0
            ? `${kindName}: ${CANVAS_WORDS.loadsIntoTitle(writes, at.datasetName)}${/ \(\d+\)$/.exec(label)?.[0] ?? ""}`
            : `${kindName}: ${label}`
          : b.expert
            ? `${CANVAS_WORDS.expert}, ${kindName}: ${label}`
            : `${kindName}: ${label}${item !== undefined ? ` (${text(item["ref"])})` : ""}${unchosen ? `, ${CANVAS_WORDS.choose}` : ""}`;
    const key = b.kind === "item" ? `item:${entities.findIndex((e) => text(e["ref"]) === b.id) + 1}` : b.key;
    const slug = key.replace(/[^A-Za-z0-9_-]/g, "-");
    const href =
      at.edit !== undefined
        ? `#edit-${b.kind === "end" ? `step-${b.id.replace(/[^A-Za-z0-9_-]/g, "-")}` : slug}`
        : b.kind === "step" || b.kind === "end"
          ? `${at.here}&step=${encodeURIComponent(b.id)}#drawer`
          : b.kind === "item"
            ? `${at.here}&item=${entities.findIndex((e) => text(e["ref"]) === b.id) + 1}#drawer`
            : `${at.here}&link=${b.id}#drawer`;
    const chosen = at.chosen !== null && at.chosen === key;
    const linkIndex = Number(b.id) - 1;
    const open =
      at.edit === undefined ? null : b.kind === "item" ? `open:item:${b.id}` : b.kind === "link" ? `open:link:${linkIndex}` : `open:${b.id}`;
    // Remove as the drawer offers it: a source or a step (an expert step to a holder of the right alone), an item, a link.
    const removable = b.kind === "step" && (nodeKind === "source" || (STAGING_KINDS.has(nodeKind) && (!EXPERT_KINDS.has(nodeKind) || at.edit?.expertRight === true)));
    const remove =
      at.edit === undefined ? null : b.kind === "item" ? `remove-item:${b.id}` : b.kind === "link" ? `remove-link:${linkIndex}` : removable ? `remove:${b.id}` : null;
    const top = rowTop(b.row);
    const height = heightOf(b);
    const noteTexts: string[] =
      b.kind === "end"
        ? []
        : b.kind === "item"
          ? [unchosen ? CANVAS_WORDS.chooseShort : text(item?.["match_on"]) !== "" ? CANVAS_WORDS.matchOn(text(item?.["match_on"])) : CANVAS_WORDS.noMatch]
          : b.kind === "link"
            ? [CANVAS_WORDS.fromTo(linkAt === undefined ? "" : (typeOf.get(ends(linkAt).head) ?? ends(linkAt).head), linkAt === undefined ? "" : (typeOf.get(ends(linkAt).to) ?? ends(linkAt).to))]
            : sidesOf(b)
              ? [CANVAS_WORDS.leftInput(kindName), CANVAS_WORDS.rightInput(kindName)]
              : nodeKind === "source"
                ? shownColumns(b) === 0
                  ? [kindName]
                  : []
                : [kindName];
    const headH = headHOf(b);
    const folded = foldedOf(b);
    const rowY = (i: number): number => top + headH + i * ROW;
    const summary = folded && b.kind !== "end" ? summaryOf(b, noteTexts) : null;
    return {
      key,
      slug,
      href,
      // A summary cut to the box's width is whole in the box's title (rule 2).
      title: summary === null ? title : `${title}. ${summary}`,
      lines: [clip(unchosen ? CANVAS_WORDS.chooseShort : kindName, 22), clip(label, 22)],
      head: wrapTwo(headTextOf(b), titleChars).join(" "),
      headLines: wrapTwo(headTextOf(b), titleChars),
      headH,
      headY: top + (headH === HEAD_H_TWO ? 19 : 20),
      ruleY: top + headH,
      notes: folded ? [] : noteTexts.map((t, i) => ({ text: clip(t, 26), y: rowY(i) + 14 })),
      collapsed: folded,
      summary: summary === null ? null : { text: clip(summary, 26), y: rowY(0) + 14 },
      fold:
        at.edit === undefined || b.kind === "end"
          ? null
          : { x: PAD + shift(b.column, b.kind) * COL_W + BOX_W - FOLD_SIZE - 4, y: top + (headH - FOLD_SIZE) / 2, size: FOLD_SIZE, expanded: !folded, label: folded ? CANVAS_WORDS.unfoldBox : CANVAS_WORDS.foldBox },
      x: PAD + shift(b.column, b.kind) * COL_W,
      y: top,
      w: BOX_W,
      h: height,
      columns: (() => {
        if (folded) return [];
        const all = columnsOf(b);
        const shown = all.length > MAX_COLUMNS ? all.slice(0, MAX_COLUMNS) : all;
        const isSource = nodeKind === "source";
        const rows = shown.map((c) => ({ text: clip(c, 21), dot: isSource }));
        if (all.length > MAX_COLUMNS) rows.push({ text: CANVAS_WORDS.moreColumns(all.length - MAX_COLUMNS), dot: false });
        return rows.map((r, i) => ({ ...r, y: rowY(noteTexts.length + i) + 14, cy: rowY(noteTexts.length + i) + ROW / 2 }));
      })(),
      classes: ["pipeline-canvas__box", `pipeline-canvas__box--${b.kind}`, nodeKind === "source" ? "pipeline-canvas__box--source" : "", b.expert ? "pipeline-canvas__box--expert" : "", unchosen ? "pipeline-canvas__box--unchosen" : "", chosen ? "pipeline-canvas__box--chosen" : ""].filter(Boolean).join(" "),
      open,
      remove,
      sides: !folded && at.edit !== undefined && b.kind === "step" && (nodeKind === "join" || nodeKind === "fuzzy_match"),
    };
  });
  const placed = new Map(boxes.map((b) => [b.key, b]));
  const lines: DrawnLine[] = [];
  const said: string[] = [];
  const arrivals = new Map<string, number>();
  for (const l of layout.lines) {
    // The layout counts items from 1 in the template's order, as the boxes' keys do.
    const a = placed.get(l.from);
    const b = placed.get(l.to);
    if (a === undefined || b === undefined) continue;
    const x1 = a.x + a.w;
    const y1 = a.y + a.headH / 2;
    const x2 = b.x;
    // Into a box that reads two (a Join): the first line to its left row, the second to its right (izi 069); else into the title row.
    const seen = (arrivals.get(b.key) ?? 0) + 1;
    arrivals.set(b.key, seen);
    const y2 = b.sides ? b.y + b.headH + (seen === 1 ? ROW / 2 : ROW * 1.5) : b.y + b.headH / 2;
    const mid = Math.round((x1 + x2) / 2);
    const [fromId, toId] = [a.key.slice(a.key.indexOf(":") + 1), b.key.slice(b.key.indexOf(":") + 1)];
    const unline = at.edit !== undefined && b.key.startsWith("step:") && a.key.startsWith("step:") && (at.edit.inputs[toId] ?? []).includes(fromId) ? `unline:${toId}:${fromId}` : null;
    lines.push({ from: a.key, to: b.key, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 6} ${y2}`, head: `M ${x2 - 8} ${y2 - 5} L ${x2} ${y2} L ${x2 - 8} ${y2 + 5} Z`, unline });
    said.push(CANVAS_WORDS.feeds(a.title.slice(a.title.indexOf(": ") + 2), b.title.slice(b.title.indexOf(": ") + 2)));
  }
  const lastStepColumn = Math.max(0, ...layout.boxes.filter((b) => b.kind === "step").map((b) => b.column));
  const warning = writesNothing ? { x: PAD + (lastStepColumn + 1) * COL_W, y: PAD + HEAD_H_ONE / 2, text: CANVAS_WORDS.writesNothing } : null;
  // The columns in words too, so the figure's text equivalent holds them (slice 10).
  for (const b of layout.boxes) {
    const all = columnsOf(b);
    if (all.length > 0) said.push(CANVAS_WORDS.hasColumns(name(b.key), all));
  }
  return {
    width: PAD * 2 + Math.max(1, columns) * COL_W - (COL_W - BOX_W),
    height: rowTop(Math.max(1, layout.rows)) - GAP_Y + PAD,
    boxes,
    lines,
    said,
    warning,
    editing: at.edit === undefined ? null : { words: JSON.stringify({ ...CANVAS_EDIT_WORDS, named: at.edit.named, linkTypes: at.edit.linkTypes, tips: at.edit.tips ?? {} }), focus: at.edit.focus },
  };
}
