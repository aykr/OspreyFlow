// How the live graph draws its labels, as 0.6.0 drew them (its `nodeLabel.ts` and `labelStyle.ts` in the workspace canvas folder at tag v0.6.0), with
// no DOM and no Sigma in it: 12px text in the page's ink, cut in the middle over 28 characters (the first 19 and the last 4, so both ends of an
// address or an account stay readable), each label on a backing of the canvas's ground so no line runs through it; and a link's label only when the
// view is zoomed in close, or the link belongs to an item chosen or under the pointer. The page gives Sigma these as styles.

/** The size of an item's label, in pixels (ADR-155; the frozen prototype's graph draws 12.5). */
export const LABEL_PX = 12;
/** The size of a link's label, in pixels (the prototype draws them at 11). */
export const LINK_LABEL_PX = 11;
/** The backing's margin round a label, in pixels. */
export const LABEL_BACKING_PX = 2;
/** At this camera ratio or closer (Sigma's ratio falls as the view zooms in; 1 shows the whole drawing) every link is named. */
export const CLOSE_RATIO = 0.45;

const MAX_CHARS = 28;
const KEEP_HEAD = 19;
const KEEP_TAIL = 4;

/** `text` when it is 28 characters or fewer; otherwise its first 19 and last 4, an ellipsis between (0.6.0's `middleTruncate`). */
export function middleTruncate(text: string, max = MAX_CHARS): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return chars.slice(0, KEEP_HEAD).join("") + "…" + chars.slice(chars.length - KEEP_TAIL).join("");
}

/** The two colours a label is drawn with: the text's ink, and the canvas's ground the backing takes. */
export interface LabelInks {
  ink: string;
  ground: string;
}

/** Sigma node-label styles: 12px, in the ink, cut in the middle, on a backing. */
export function nodeLabelStyle(inks: LabelInks) {
  return {
    label: (attributes: { label?: unknown }): string => (typeof attributes.label === "string" ? middleTruncate(attributes.label) : ""),
    labelSize: LABEL_PX,
    labelColor: inks.ink,
    labelBackgroundColor: inks.ground,
    labelBackgroundPadding: LABEL_BACKING_PX,
  };
}

/** Sigma link-label styles: 11px, in the ink, over the line on a backing, so the line is not drawn through the words. */
export function edgeLabelStyle(inks: LabelInks) {
  return {
    labelSize: LINK_LABEL_PX,
    labelColor: inks.ink,
    labelPosition: "over" as const,
    labelBackgroundColor: inks.ground,
    labelBackgroundPadding: LABEL_BACKING_PX,
  };
}

export interface LinkEnds {
  id: string;
  source: string;
  target: string;
}

/** The links named now: all of them zoomed in close; otherwise those of the chosen items and of the item under the pointer. */
export function linkLabelled(edges: readonly LinkEnds[], now: { chosen: ReadonlySet<string>; hovered: string | null; ratio: number }): Set<string> {
  const close = now.ratio <= CLOSE_RATIO;
  const out = new Set<string>();
  const touches = (id: string): boolean => now.chosen.has(id) || id === now.hovered;
  for (const edge of edges) if (close || touches(edge.source) || touches(edge.target)) out.add(edge.id);
  return out;
}
