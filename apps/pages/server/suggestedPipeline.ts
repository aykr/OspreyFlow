/**
 * *Use the suggested mapping* in the Pipeline editor, as a before and after the person accepts (D-205, the owner's ruling on
 * hand-off 019; ADR-140 Amendment 23b, the second narrow exception to Amendment 23 point 7's "no accept all"; v9's button in the
 * editor's bar). `pipelineEditor.ts` calls `suggestedPipelineOf` for the `suggest` and `suggest-accept` actions and `comparisonOf`
 * to draw what it gives; `tree-govuk/studio/pipeline-suggestion.njk` draws the comparison.
 *
 * **What it suggests.** Only what the per-field suggestions (MF10 to MF12, `glass-shared`'s `suggestMapping`) already say, worked out
 * from the same three reads, each as the person: the pipeline's profile (`GET …/profile`), the adapter catalogue
 * (`GET /v1/ingest/transforms`) and the dataset's domain model (`GET /v1/datasets/{id}/ontology`). For each item, in the template's
 * order, its unbound fields are given the suggestions the Map step would draw beside them, from the columns no binding reads and none
 * ignores, a column suggested for one item not suggested again for the next. A pipeline with no item is given the one item whose type
 * the suggestions fit best, the model's order breaking a tie (`buildPipeline.ts`'s rule, Amendment 23a), added as the editor's own Add
 * adds it, with nothing chosen for the person on a match. **No step and no link is suggested**: no read suggests either, and none is
 * added here (the hand-off's stop condition; the comparison says so in words).
 *
 * **What it changes.** Nothing, until Accept: the comparison is drawn from the working copy and leaves it as it was. Accept works the
 * suggestion out again and applies it only when it is the one shown; it is then one change of the working copy, undone by Discard
 * changes like any edit, and Save the pipeline sends it with `applied_via: "use_suggested_mapping"`, which the Conduit writes in the
 * same audit entry a binding by hand writes, in the person's name.
 */
import { suggestedMapping } from "@ospreyflow/glass-shared";

import type { Conduit } from "./conduit.js";
import { catalogueOf, columnsOf, fieldsOf, readers } from "./mapStep.js";
import type { Template, Unmapped } from "./mapStep.js";
import { addTargetItem } from "./pipelineTargets.js";
import type { Model } from "./pipelineTargets.js";

/** The action Save the pipeline names when the working copy holds an accepted suggestion (`RowTemplateUpdateInput.applied_via`). */
export const APPLIED_VIA = "use_suggested_mapping";

export const SUGGEST_WORDS = {
  button: "Use the suggested mapping",
  heading: "The suggested mapping",
  lede: "Your pipeline now, and as the suggestion would make it, side by side. Nothing has changed yet: nothing is changed until you press Accept.",
  heads: ["", "Now", "Suggested", "What changes"],
  steps: "Steps",
  items: "Items",
  links: "Links",
  none: "None",
  noneOf: (what: string) => `${what}: none.`,
  noFieldBound: "No field bound",
  binding: (field: string, columns: string[], transform: string, rate: number | undefined) =>
    `${field}: ${columns.join(", ")}${transform === "" ? "" : ` through ${transform}`}${rate === undefined ? "" : ` (${Math.round(rate * 100)}%)`}`,
  binds: (fields: string[]) => `binds ${fields.join(", ")}`,
  unbinds: (fields: string[]) => `unbinds ${fields.join(", ")}`,
  rebinds: (fields: string[]) => `binds ${fields.join(", ")} to other columns`,
  summary: (fields: number, added: number, changed: number) =>
    `The suggestion binds ${fields} ${fields === 1 ? "field" : "fields"}: it adds ${added === 0 ? "no item" : added === 1 ? "1 item" : `${added} items`} and changes ${changed === 0 ? "none" : changed === 1 ? "1 item" : `${changed} items`}. It removes nothing.`,
  notSuggested:
    "No step and no link is suggested: the suggestions come from the source's profile, which points a column at an item's field and says nothing of steps or links. Add those yourself, before or after accepting.",
  nothing: "There is nothing to suggest for this pipeline: no column the profile recognised fits a field that is not bound.",
  accept: "Accept",
  notNow: "Not now",
  acceptHint: "Accept puts all of it into the pipeline you are editing as one change. Save the pipeline keeps it; Discard changes undoes it.",
  applied: (n: number) => `Applied the suggested mapping: ${n} ${n === 1 ? "field" : "fields"} bound. This is one change, not saved: Save the pipeline keeps it; Discard changes undoes it.`,
  // Refusals, each in words; nothing is changed.
  refused: "The suggested mapping cannot be shown to you here.",
  failed: "The suggested mapping could not be worked out just now. Try again in a few minutes.",
  needsRight: "Using the suggested mapping needs the right to edit pipelines, which you do not hold, so nothing was changed.",
  notShown: "The suggested mapping is not the one shown, so nothing was changed. Look at it again below.",
} as const;

export interface Applied {
  ref: string;
  field: string;
  column: string;
  adapter: string;
  rate: number;
}

export type Suggested = { kind: "suggested"; after: Template; applied: Applied[] } | { kind: "refused" } | { kind: "failed" };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const boundColumns = (b: unknown): string[] => (isObject(b) ? [...(typeof b["field"] === "string" ? [b["field"]] : []), ...(Array.isArray(b["fields"]) ? b["fields"].map(String) : [])] : []);

/** The suggestion for the working copy's template, its reads made now as the person; `refused` or `failed` for a read that was. */
export async function suggestedPipelineOf(conduit: Conduit, where: { datasetId: string; pipelineId: string }, at: { template: Template; unmapped: Unmapped[]; model: Model | null }): Promise<Suggested> {
  const columns = await columnsOf(conduit, where);
  if (columns === "refused") return { kind: "refused" };
  if (columns === "failed" || columns === "ended") return { kind: "failed" };
  const catalogue = await catalogueOf(conduit);
  if (catalogue === "refused") return { kind: "refused" };
  if (catalogue === "failed" || at.model === null) return { kind: "failed" };
  const model = at.model;
  const taken = new Set<string>([...readers(at.template).keys(), ...at.unmapped.map((u) => u.field)]);
  const suggestFor = (type: string, properties: Record<string, unknown>): ReturnType<typeof suggestedMapping.suggestMapping> => {
    const unbound = fieldsOf(model, type).filter((f) => boundColumns(properties[f.name]).length === 0).map((f) => f.name);
    return suggestedMapping.suggestMapping(unbound, columns, taken, catalogue);
  };
  const applied: Applied[] = [];
  let after: Template = at.template;
  if (at.template.entities.length === 0) {
    // No item: the one whose type the suggestions fit best (buildPipeline's rule), added as the editor's own Add adds it.
    let best: { type: string; found: ReturnType<typeof suggestedMapping.suggestMapping> } | null = null;
    for (const t of model.types) {
      const found = suggestFor(t.name, {});
      if (found.length > (best?.found.length ?? 0)) best = { type: t.name, found };
    }
    if (best !== null) {
      const grown = addTargetItem(at.template as never, best.type, model);
      const ref = (grown.open ?? "item:").slice(5);
      const properties: Record<string, unknown> = {};
      for (const s of best.found) {
        properties[s.field] = { field: s.column, transform: s.adapter };
        applied.push({ ref, ...s });
      }
      const made = grown.template as unknown as Template;
      after = { ...made, entities: made.entities.map((e) => (e.ref === ref ? { ...e, properties } : e)) };
    }
  } else {
    after = {
      ...at.template,
      entities: at.template.entities.map((e) => {
        const found = suggestFor(e.type, e.properties ?? {});
        if (found.length === 0) return e;
        for (const s of found) {
          taken.add(s.column);
          applied.push({ ref: e.ref, ...s });
        }
        return { ...e, properties: { ...(e.properties ?? {}), ...Object.fromEntries(found.map((s) => [s.field, { field: s.column, transform: s.adapter }])) } };
      }),
    };
  }
  return { kind: "suggested", after, applied };
}

// ------------------------------------------------------------------------------------------------ the comparison

export type Mark = "Added" | "Changed" | "Removed" | "Unchanged";
export interface Row {
  name: string;
  now: string[];
  after: string[];
  mark: Mark;
  /** What changes, after the mark, in words ("binds delivered_at, msisdn"); "" for none. */
  what: string;
  /** The mark and what changes as one sentence ("Changed: binds msisdn"). */
  change: string;
  /** The tag's colour, beside its word, never instead of it. */
  colour: "green" | "blue" | "red" | "grey";
}
type Loose = { entities: { ref: string; type: string; properties?: Record<string, unknown> }[]; edges: { type: string; from?: string; to: string }[] };

const COLOUR: Record<Mark, Row["colour"]> = { Added: "green", Changed: "blue", Removed: "red", Unchanged: "grey" };
const row = (name: string, now: string[], after: string[], mark: Mark, what = ""): Row => ({ name, now, after, mark, what, change: what === "" ? mark : `${mark}: ${what}`, colour: COLOUR[mark] });
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * The template before and after, item by item and link by link, each marked Added, Changed, Removed or Unchanged in words, with the
 * steps (which no suggestion changes) listed as they are. `rates` gives a suggested binding's rate, by `ref.field`.
 */
export function compareTemplates(before: Loose, after: Loose, steps: string[], rates: Record<string, number> = {}): { steps: Row[]; items: Row[]; links: Row[] } {
  const bindings = (ref: string, properties: Record<string, unknown> | undefined, withRates: boolean): string[] => {
    const lines = Object.entries(properties ?? {})
      .filter(([, b]) => boundColumns(b).length > 0)
      .map(([field, b]) => SUGGEST_WORDS.binding(field, boundColumns(b), isObject(b) && typeof b["transform"] === "string" ? b["transform"] : "", withRates ? rates[`${ref}.${field}`] : undefined));
    return lines.length === 0 ? [SUGGEST_WORDS.noFieldBound] : lines;
  };
  const items: Row[] = [];
  const had = new Map(before.entities.map((e) => [e.ref, e]));
  const has = new Set(after.entities.map((e) => e.ref));
  for (const e of after.entities) {
    const was = had.get(e.ref);
    const name = `${e.type} ${e.ref}`;
    const now = was === undefined ? [SUGGEST_WORDS.none] : bindings(e.ref, was.properties, false);
    const then = bindings(e.ref, e.properties, true);
    const bound = (p: Record<string, unknown> | undefined): Map<string, unknown> => new Map(Object.entries(p ?? {}).filter(([, b]) => boundColumns(b).length > 0));
    const a = bound(was?.properties);
    const b = bound(e.properties);
    const binds = [...b.keys()].filter((f) => !a.has(f));
    const unbinds = [...a.keys()].filter((f) => !b.has(f));
    const rebinds = [...b.keys()].filter((f) => a.has(f) && !same(a.get(f), b.get(f)));
    const what = [binds.length > 0 ? SUGGEST_WORDS.binds(binds) : "", unbinds.length > 0 ? SUGGEST_WORDS.unbinds(unbinds) : "", rebinds.length > 0 ? SUGGEST_WORDS.rebinds(rebinds) : ""].filter((w) => w !== "").join("; ");
    if (was === undefined) items.push(row(name, now, then, "Added", what));
    else if (what === "" && same({ ...was, properties: undefined }, { ...e, properties: undefined })) items.push(row(name, now, then, "Unchanged"));
    else items.push(row(name, now, then, "Changed", what));
  }
  for (const e of before.entities) if (!has.has(e.ref)) items.push(row(`${e.type} ${e.ref}`, bindings(e.ref, e.properties, false), [SUGGEST_WORDS.none], "Removed"));
  const linkName = (l: Loose["edges"][number]): string => `${l.type}: ${l.from ?? ""} to ${l.to}`;
  const links: Row[] = [];
  const left = [...before.edges];
  for (const l of after.edges) {
    const at = left.findIndex((x) => x.type === l.type && x.from === l.from && x.to === l.to);
    if (at === -1) {
      links.push(row(linkName(l), [SUGGEST_WORDS.none], [linkName(l)], "Added"));
      continue;
    }
    const was = left.splice(at, 1)[0];
    links.push(row(linkName(l), [linkName(l)], [linkName(l)], same(was, l) ? "Unchanged" : "Changed"));
  }
  for (const l of left) links.push(row(linkName(l), [linkName(l)], [SUGGEST_WORDS.none], "Removed"));
  return { steps: steps.map((s) => row(s, [s], [s], "Unchanged")), items, links };
}

/** The comparison as the page draws it (`pipeline-suggestion.njk`): its words, its three tables, and what Accept carries. */
export interface SuggestionView {
  heading: string;
  lede: string;
  /** A refusal, a failure or "nothing to suggest", in words; `alert` for a failure. */
  words: string | null;
  alert: boolean;
  summary: string | null;
  heads: readonly string[];
  parts: { caption: string; rows: Row[]; empty: string }[] | null;
  notSuggested: string;
  /** The template Accept applies, carried for the post to compare with what it works out again (never applied as sent). */
  shown: string;
  accept: { label: string; hint: string } | null;
  notNow: string;
}

export function comparisonOf(before: Template, suggested: Suggested, steps: string[], words: string | null = null): SuggestionView {
  const W = SUGGEST_WORDS;
  const base: SuggestionView = { heading: W.heading, lede: W.lede, words, alert: false, summary: null, heads: W.heads, parts: null, notSuggested: W.notSuggested, shown: "", accept: null, notNow: W.notNow };
  if (suggested.kind === "refused") return { ...base, words: W.refused };
  if (suggested.kind === "failed") return { ...base, words: W.failed, alert: true };
  if (suggested.applied.length === 0) return { ...base, words: W.nothing };
  const rates = Object.fromEntries(suggested.applied.map((a) => [`${a.ref}.${a.field}`, a.rate]));
  const c = compareTemplates(before as unknown as Loose, suggested.after as unknown as Loose, steps, rates);
  return {
    ...base,
    summary: W.summary(suggested.applied.length, c.items.filter((r) => r.mark === "Added").length, c.items.filter((r) => r.mark === "Changed").length),
    parts: [
      { caption: W.steps, rows: c.steps, empty: W.noneOf(W.steps) },
      { caption: W.items, rows: c.items, empty: W.noneOf(W.items) },
      { caption: W.links, rows: c.links, empty: W.noneOf(W.links) },
    ],
    shown: JSON.stringify(suggested.after),
    accept: { label: W.accept, hint: W.acceptHint },
  };
}
