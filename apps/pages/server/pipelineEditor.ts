/**
 * The pipeline editor's page on the GOV.UK tree (slice IS4c1): what the editing forms draw, and what each POST does with the
 * working copy (`pipelineEditing.ts` holds the edits, the reads and the save). `pipelines.ts` calls `editorPage` for
 * `&view=edit` and for a POST that carries `working`.
 */
import type { Request } from "express";

import type { Conduit } from "./conduit.js";
import {
  DERIVE_SETTINGS,
  EDIT_WORDS,
  FILTER_CHOICES,
  ONE_INPUT,
  SETTABLE,
  columnInto,
  columnsOf,
  editAsSql,
  sqlCheckOf,
  EXPERT,
  EXPERT_RIGHT,
  lineTo,
  linesInto,
  unlineFrom,
  TEXT_ADAPTERS,
  addTo,
  applyTo,
  canonical,
  gateOf,
  offeredOf,
  readWorking,
  removeFrom,
  rightsOf,
  savePipeline,
  sourcesOf,
} from "./pipelineEditing.js";
import type { Columns, Edited, Gate, OfferedList, Source } from "./pipelineEditing.js";
import { KIND_NAMES } from "./views/datasetMapWords.js";
import { DERIVE_OPERATIONS, FUZZY_BLOCKS, FUZZY_METHODS, KEY_LABELS, MATCH_LIBRARY_SAID, MATCH_MADE_BY, SETTING_LABELS, THRESHOLD_HINT, drawerOf, thresholdSaid } from "./views/pipelineWords.js";
import { readPipeline } from "./views/pipelinesWords.js";
import { pipelineCanvas } from "@ospreyflow/glass-shared";

import { ITEM_TIP, LINK_TIP, SOURCE_TIP, STEP_TIPS, canvasOf, readinessOf, withArticle } from "./views/pipelineCanvasWords.js";
import type { CanvasView } from "./views/pipelineCanvasWords.js";
import type { DrawnStep } from "./views/pipelinesWords.js";
import { TARGET_WORDS, addTargetItem, addTargetLink, applyItem, chooseLink, lineIntoTargets, modelOf, readTemplate, removeTarget, tableName, templateIn, writesSomething } from "./pipelineTargets.js";
import type { TargetEdit } from "./pipelineTargets.js";
import { actionsView } from "./pipelineActions.js";
import { catalogueOf, columnsOf as mapColumnsOf, handlingOf, mapActionOf, mapCarried, mapViewOf, readUnmapped } from "./mapStep.js";
import type { MapState, MapView, Template as MapTemplate } from "./mapStep.js";
import type { ActionsView } from "./pipelineActions.js";
import { PREVIEW_WORDS, previewOf } from "./pipelinePreview.js";
import { ConduitUnreachable, v1 } from "./conduit.js";
import { APPLIED_VIA, SUGGEST_WORDS, comparisonOf, suggestedPipelineOf } from "./suggestedPipeline.js";
import type { Suggested, SuggestionView } from "./suggestedPipeline.js";
import { readProfile } from "./views/sourcePageWords.js";

/**
 * A box's columns as the person may read them, as its drawing lists them (batch 1, slice 10; dfl 016): a source's own profile, else
 * its registered source's profile; a step's staging preview, or the first source's sample. Null when none is read. A line from a
 * column's dot is judged against these (dfl 017).
 */
async function knownColumnsOf(
  conduit: Conduit,
  where: { datasetId: string; pipelineId: string },
  graph: Graph,
  id: string,
  draft: { file: string; sources: readonly Source[] | null },
): Promise<string[] | null> {
  const n = (graph.nodes ?? []).find((m) => m.id === id);
  if (n === undefined) return null;
  if (n.kind === "source") {
    const first = (graph.nodes ?? []).find((m) => m.kind === "source")?.id === id;
    const own = first ? await ownProfileColumns(conduit, where) : null;
    if (own !== null) return own;
    const sourceId = registeredSourceOf(n, first, draft);
    const registered = sourceId === "" ? null : await profileColumns(conduit, where.datasetId, sourceId);
    if (registered !== null) return registered;
  }
  const c = await columnsOf(conduit, where, graph as Parameters<typeof columnsOf>[2], id);
  return c.kind === "known" ? c.columns : null;
}

/** The pipeline's own source's columns, from its own profile (`GET …/profile`) as the person may read it (slice 10); null when not read. */
async function ownProfileColumns(conduit: Conduit, at: { datasetId: string; pipelineId: string }): Promise<string[] | null> {
  try {
    const reply = await conduit({ path: v1("datasets", at.datasetId, "ingest", "recipes", at.pipelineId, "profile") });
    const json = reply.json as { columns?: unknown } | undefined;
    if (reply.status !== 200 || !Array.isArray(json?.columns)) return null;
    const names = (json.columns as unknown[]).map((c) => (c as { name?: unknown } | null)?.name).filter((n): n is string => typeof n === "string");
    return names.length > 0 ? names : null;
  } catch (error) {
    if (error instanceof ConduitUnreachable) return null;
    throw error;
  }
}

/**
 * The registered source a source box reads: its own `source_id`; else (dfl 019) the dataset's registered source whose location is the
 * box's file, the node's own or, for the first source, the draft's. The demo's drafts (`seed_pid.starting_pipeline`) and a v1 draft's
 * chain (`pipeline_from_recipe`) name no `source_id`, and their source node names no file: the file is the draft's `source_location`.
 * Matched on the location exactly, as the Conduit's listing names a file; `""` when none matches, and nothing is guessed.
 */
function registeredSourceOf(n: { config?: Record<string, unknown> }, first: boolean, draft: { file: string; sources: readonly Source[] | null }): string {
  const own = typeof n.config?.["source_id"] === "string" ? (n.config["source_id"] as string) : "";
  if (own !== "") return own;
  const file = (typeof n.config?.["source_location"] === "string" ? (n.config["source_location"] as string) : "") || (first ? draft.file : "");
  if (file === "" || draft.sources === null) return "";
  return draft.sources.find((r) => r.location === file)?.id ?? "";
}

/** A registered source's columns, from its profile as the person may read it (batch 1, slice 10); null when not read. */
async function profileColumns(conduit: Conduit, datasetId: string, sourceId: string): Promise<string[] | null> {
  try {
    const reply = await conduit({ path: v1("datasets", datasetId, "sources", sourceId, "profile") });
    const profile = reply.status === 200 ? readProfile(reply.json) : undefined;
    return profile === undefined ? null : profile.columns.map((c) => c.name);
  } catch (error) {
    if (error instanceof ConduitUnreachable) return null;
    throw error;
  }
}
import type { PreviewView } from "./pipelinePreview.js";

type Graph = { nodes?: { id: string; kind: string; label: string; config?: Record<string, unknown> }[]; edges?: { source: string; target: string }[] };

export type Field =
  | { kind: "text"; name: string; label: string; value: string; hint?: string }
  | { kind: "select"; name: string; label: string; value: string; options: { value: string; label: string }[] }
  | { kind: "legend"; text: string }
  | { kind: "radios"; name: string; label: string; value: string; options: { value: string; label: string }[] }
  | { kind: "check"; name: string; label: string; checked: boolean }
  | { kind: "hidden"; name: string; value: string }
  | { kind: "words"; text: string }
  | { kind: "textarea"; name: string; label: string; value: string; hint?: string }
  | { kind: "code"; label: string; value: string };

/** 8.21's `PUT …/recipes/{id}/label` as the person: the name stored, or the page's own sentence for its refusal (nothing of its words). */
async function renamePipeline(conduit: Conduit, where: { datasetId: string; pipelineId: string }, typed: string): Promise<{ kind: "renamed"; label: string } | { kind: "refused"; words: string }> {
  const W = EDIT_WORDS.rename;
  const label = typed.trim();
  if (label === "" || label.length > 200 || /[\r\n]/.test(label)) return { kind: "refused", words: W.oneLine };
  let reply: { status: number; json?: unknown };
  try {
    reply = await conduit({ method: "PUT", path: v1("datasets", where.datasetId, "ingest", "recipes", where.pipelineId, "label"), json: { label } });
  } catch (error) {
    if (error instanceof ConduitUnreachable) return { kind: "refused", words: W.failed };
    throw error;
  }
  if (reply.status >= 200 && reply.status < 300) return { kind: "renamed", label };
  if (reply.status === 403) return { kind: "refused", words: W.right };
  if (reply.status === 409) return { kind: "refused", words: W.notDraft };
  if (reply.status === 422) return { kind: "refused", words: W.oneLine };
  if (reply.status === 404) return { kind: "refused", words: W.gone };
  return { kind: "refused", words: W.failed };
}

export interface EditView {
  heading: string;
  /** 0.7.6 item 8.21p: the pipeline's name after a rename made on this post; null otherwise (the name read stands). */
  name: string | null;
  /** Whether the name is drawn as v8's field with Rename (a holder of `edit_pipelines`). */
  renameOffered: boolean;
  /** UX06: a rename refused, in the page's words, said at the name's own field (and in the summary, linked to the field); null otherwise. */
  renameRefusal: string | null;
  /** UX06: v9's "Edit as SQL" in the bar: the action it posts (the existing `sql:<box>`), on the open box, else the last step; null when not offered. */
  sqlAction: string | null;
  /** v9's "Use the suggested mapping" (D-205; ADR-140 Amendment 23b): offered to a holder of `edit_pipelines`, as Rename is. */
  suggestOffered: boolean;
  /** Its before and after, drawn when it was pressed (or Accept refused); null otherwise. Nothing is changed by drawing it. */
  suggestion: SuggestionView | null;
  /** `use_suggested_mapping` once an accepted suggestion is in the working copy, carried in every form for the save to name; else "". */
  via: string;
  /** Back to the dataset map (batch 1, slice 8; ruling R9): the map of the pipeline's own dataset, with the pipeline chosen. */
  backToMapHref: string;
  notSaved: string;
  working: string;
  base: string;
  changes: number;
  gate: Gate;
  /** An edit refused, in words. */
  notice: string | null;
  /** A save refused, each line one of the Conduit's words. */
  problems: string[];
  /** dfl 021: the one error summary, a change refused then the gate's refusals, each a link to what it names (`summaryOf`). */
  summary?: { text: string; href: string }[];
  steps: (DrawnStep & { action: string; slug: string; toggle: string; folded: boolean })[];
  add: { sources: { value: string; label: string }[] | null; sourcesWords: string | null; steps: { value: string; label: string }[] };
  reads: { value: string; label: string }[];
  open: {
    id: string;
    heading: string;
    fields: Field[];
    settable: boolean;
    words: string | null;
    lines: { from: string; name: string; side: string; action: string }[];
    /** Whether the step may be removed here: not an expert step, for a person without the right (slice IS4h). */
    removable: boolean;
    /** Edit as SQL, for a holder of `write_sql_transforms` alone (slice IS4h; O5 (a)). */
    editAsSql: boolean;
    /** An SQL step's Check SQL, for a holder alone. */
    checkSql: boolean;
    /** The window's preview at this step (batch 1, slice 17): of the working copy, as the person may read it. */
    preview: PreviewView;
    /** The pipeline's definition, folded away beneath the window: its own view. */
    definitionHref: string;
    /** A step with nothing to set by form here (the source, its profile, the map, the load): where it is set (dfl 009). */
    whereSet?: WhereSet | null;
  } | null;
  /** What takes the focus after a posted change (dfl 009): the problem, the Map step, the drawer, or the words saying what changed. */
  focus?: "problem" | "map" | "drawer" | "said" | "suggestion" | null;
  /** In Expert with the canvas drawn, the drawers and How to build a pipeline are drawn beside the canvas (dfl 009). */
  side?: boolean;
  /** What Check SQL said: the sandbox's gate's words, or that it refuses nothing, or why it could not be asked. */
  sqlCheck: { problems: string[]; clean: boolean; refused: string | null } | null;
  /** The line form (slice IS4c2): from any source or step, into any step, with the side for a Join. */
  line: { from: { value: string; label: string }[]; to: { value: string; label: string }[] };
  /** What an edit did that the person should know (a line that replaced what a step read). */
  said: string | null;
  targets: TargetsView;
  /** Test, Deploy, and Deploy and run now (slice IS4e): what is offered, by right, over a saved pipeline that writes something. */
  actions: ActionsView;
  discardHref: string;
  /** The canvas of the working copy (slice IS4g2a), its boxes naming the buttons above that open and remove each. */
  canvas: CanvasView | "tooLarge" | null;
  /**
   * The editor's mode (0.7.5 group 1; `spec/09_INGEST_STUDIO.md` §1.5, "Guided and expert mode"): **guided**, every person's default,
   * is the steps as a numbered list, each opening its form, beside a picture of the pipeline with nothing to press; **expert** is the
   * canvas as the editor (its palette, its dragging). The mode is only how the page is laid out: both edit the same working copy through
   * the same forms, and what a person may edit is the Conduit's rule and their right's, never the mode's. It is carried in the address
   * and in every form, and is not kept anywhere on the server (the spec's browser-kept preference is owed).
   */
  mode: "guided" | "expert";
  /** The switch's two links, each the editor on the same pipeline in that mode (the working copy is not carried: a link opens the saved one). */
  modeLinks: { guided: string; expert: string };
  /**
   * The browser keeps the mode (`modules/pipeline-mode.ts`; spec/09 §1.5: a per-person preference in the browser, no server preference).
   * `chosen` is true when the address or the form named a mode, which the browser then keeps; `restoreHref` is the page's own address in
   * expert mode, set only on a plain GET that named none and holds no changes, where a kept Expert is taken up. Never on a post, so a
   * working copy is never navigated away from. With no script neither is read: the address alone decides.
   */
  keep: { chosen: boolean; restoreHref: string | null };
  /** The prototype's readiness line under Finish (dfl 006), from the canvas drawn; null where none is drawn. */
  readiness?: string | null;
  /** The columns ignored, carried in every form (slice IS4m1a), and the Map step when it is open. */
  unmapped: string;
  /** D-254 (p50): the boxes folded to their title row, their keys joined by a comma, carried in every form; the working copy is untouched. */
  collapsed: string;
  /** v9.2 (hand-off 097 point 3): the bar's "Fold every box", or "Unfold every box" once none is open; null with no box to fold. */
  foldAll: string | null;
  /** v9.2: the fold just pressed (a box's key, or "all" for the bar's), given the focus when the page is drawn again (scripts off as on). */
  foldFocus: string | null;
  map: MapView | null;
}

/** The targets as the editor draws them (slice IS4c3): each item and link a button to its drawer, and their one table. */
export interface TargetsView {
  table: string;
  writesNothing: boolean;
  things: { heading: string; kind: string; name: string; action: string; slug: string; toggle: string; folded: boolean }[];
  types: { group: string; options: { value: string; label: string }[] }[] | null;
  typesWords: string | null;
  items: { value: string; label: string }[];
  /** An item's or a link's drawer, when one is open. */
  open:
    | { kind: "item"; ref: string; heading: string; name: string; type: string; poleClass: string; choice: string; matchOn: string; findable: string[] }
    | { kind: "link"; index: number; heading: string; type: string; from: string; to: string }
    | null;
  /** The link chooser, after From and To were chosen. */
  newLink: { from: string; to: string; fromName: string; toName: string; types: string[] } | null;
  template: string;
  baseTemplate: string;
}

export type EditorAnswer = { kind: "page"; status: number; view: EditView } | { kind: "saved"; location: string } | { kind: "tampered" };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" ? String(value) : "");
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The matching library, with its version, as the Conduit names it (`GET …/probable-match-rules`, read as the person; P.A): undefined where it
 * is not read (no right, a failed read), never guessed. */
async function libraryOf(conduit: Conduit, datasetId: string): Promise<string | undefined> {
  try {
    const reply = await conduit({ path: v1("datasets", datasetId, "probable-match-rules") });
    const library = (reply.json as { library?: unknown } | undefined)?.library;
    return reply.status === 200 && typeof library === "string" ? library : undefined;
  } catch (error) {
    if (error instanceof ConduitUnreachable) return undefined;
    throw error;
  }
}

/** The fields of an open step's settings form, its stored values filled in, each repeating group with one blank row more. */
/** A key column of one side: a select of the box's columns where they are known, a sentence where they are withheld, else a field. */
function keyField(name: string, label: string, value: string, columns: Columns | undefined): Field[] {
  if (columns?.kind === "withheld") return [{ kind: "words", text: `${label}: ${EDIT_WORDS.noColumns}` }];
  if (columns?.kind === "known") return [{ kind: "select", name, label, value, options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...columns.columns.map((c) => ({ value: c, label: c }))] }];
  return [{ kind: "text", name, label, value, hint: EDIT_WORDS.typeColumns }];
}

function fieldsOf(node: NonNullable<Graph["nodes"]>[number], graph: Graph, lists: OfferedList[] | null, sides: { left?: Columns; right?: Columns } = {}, refs?: string[], library?: string): { fields: Field[]; words: string | null } {
  const L = KEY_LABELS;
  const c = node.config ?? {};
  const tables = (graph.nodes ?? [])
    .filter((n) => n.id !== node.id && (n.kind === "source" || Object.hasOwn(KIND_NAMES, n.kind)) && n.kind !== "domain_model" && n.kind !== "profile" && n.kind !== "map" && n.kind !== "load")
    .map((n) => ({ value: n.id, label: `${n.label || n.id} (${KIND_NAMES[n.kind] ?? n.kind})` }));
  const head: Field[] = [
    { kind: "text", name: "s_label", label: L.stepName, value: node.label },
    { kind: "select", name: "s_input", label: L.reads, value: str(c["input"]), options: tables },
  ];
  const columnRows = (prefix: string, values: string[], legend: string): Field[] => [
    { kind: "legend", text: legend },
    ...[...values, ""].map((v, i): Field => ({ kind: "text", name: `${prefix}${i + 1}_column`, label: EDIT_WORDS.column(i + 1), value: v })),
  ];
  switch (node.kind) {
    case "lookup": {
      const added = list(c["add"]).filter(isObject);
      return {
        words: lists === null ? EDIT_WORDS.listsUnreadable : null,
        fields: [
          ...head,
          { kind: "select", name: "s_list", label: L.referenceList, value: str(c["list"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...(lists ?? []).map((l) => ({ value: l.id, label: l.name }))] },
          { kind: "text", name: "s_on", label: L.matchOnColumn, value: str(c["on"]) },
          { kind: "select", name: "s_normalise", label: L.normaliseKey, value: str(c["normalise"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...TEXT_ADAPTERS.map((a) => ({ value: a, label: a }))] },
          { kind: "legend", text: L.bringAcross },
          ...[...added, {}].flatMap((a, i): Field[] => [
            { kind: "text", name: `a${i + 1}_column`, label: EDIT_WORDS.column(i + 1), value: str((a as Record<string, unknown>)["column"]) },
            { kind: "text", name: `a${i + 1}_as`, label: EDIT_WORDS.nameIt(i + 1), value: str((a as Record<string, unknown>)["as"]) },
          ]),
        ],
      };
    }
    case "filter": {
      const keep = list(c["keep"]).filter(isObject);
      return {
        words: null,
        fields: [
          ...head,
          ...[...keep, {}].flatMap((k, i): Field[] => {
            const cond = k as Record<string, unknown>;
            const test = cond["is"] !== undefined ? str(cond["is"]) : cond["in"] !== undefined ? "in" : cond["equals"] !== undefined ? "equals" : "equals";
            const value = cond["in"] !== undefined ? list(cond["in"]).map(str).join("|") : str(cond["equals"]);
            return [
              { kind: "legend", text: EDIT_WORDS.condition(i + 1) },
              { kind: "text", name: `c${i + 1}_field`, label: EDIT_WORDS.column(i + 1), value: str(cond["field"]) },
              { kind: "select", name: `c${i + 1}_test`, label: EDIT_WORDS.test(i + 1), value: test, options: FILTER_CHOICES.map((f) => ({ value: f.value, label: f.words })) },
              { kind: "text", name: `c${i + 1}_value`, label: EDIT_WORDS.value(i + 1), value, hint: EDIT_WORDS.valueHint },
            ];
          }),
        ],
      };
    }
    case "derive": {
      const operation = str(c["operation"]) || "concat";
      const settings = isObject(c["settings"]) ? c["settings"] : {};
      const typed: Field[] = (DERIVE_SETTINGS[operation] ?? []).map((key): Field => {
        const label = SETTING_LABELS[key] ?? key;
        if (key === "date_order") return { kind: "select", name: `d_${key}`, label, value: str(settings[key]), options: [{ value: "", label: "ISO 8601 (year first)" }, { value: "dmy", label: "Day, month, year" }, { value: "mdy", label: "Month, day, year" }] };
        if (key === "op") return { kind: "select", name: `d_${key}`, label, value: str(settings[key]) || "add", options: ["add", "subtract", "multiply", "divide"].map((v) => ({ value: v, label: v[0]?.toUpperCase() + v.slice(1) })) };
        if (key === "adapter") return { kind: "select", name: `d_${key}`, label, value: str(settings[key]), options: TEXT_ADAPTERS.map((a) => ({ value: a, label: a })) };
        return { kind: "text", name: `d_${key}`, label, value: str(settings[key]) };
      });
      const cases = operation === "case_when" ? [...list(settings["cases"]).filter(isObject), {}].flatMap((w, i): Field[] => [
        { kind: "text", name: `w${i + 1}_equals`, label: `When the value is ${i + 1}`, value: str((w as Record<string, unknown>)["equals"]) },
        { kind: "text", name: `w${i + 1}_then`, label: `Write ${i + 1}`, value: str((w as Record<string, unknown>)["then"]) },
      ]) : [];
      return {
        words: null,
        fields: [
          ...head,
          { kind: "text", name: "s_column", label: L.newColumn, value: str(c["column"]) },
          { kind: "select", name: "s_operation", label: L.operation, value: operation, options: (Object.keys(DERIVE_OPERATIONS) as string[]).map((o) => ({ value: o, label: DERIVE_OPERATIONS[o] as string })) },
          ...columnRows("k", list(c["columns"]).map(str), L.columnsItReads),
          ...(typed.length > 0 ? [{ kind: "legend", text: L.operationSettings } as Field, ...typed] : []),
          ...cases,
        ],
      };
    }
    case "dedupe":
      return { words: null, fields: [...head, ...columnRows("k", list(c["on"]).map(str), L.sameRowWhen)] };
    case "join": {
      const added = list(c["add"]).filter(isObject);
      const takes: Field[] =
        sides.right?.kind === "known"
          ? sides.right.columns.flatMap((col, i): Field[] => {
              const was = added.find((a) => a["column"] === col);
              return [
                { kind: "hidden", name: `t${i + 1}_column`, value: col },
                { kind: "check", name: `t${i + 1}_take`, label: col, checked: was !== undefined },
                { kind: "text", name: `t${i + 1}_as`, label: EDIT_WORDS.nameIt(i + 1), value: str(was?.["as"]) },
              ];
            })
          : sides.right?.kind === "withheld"
            ? [{ kind: "words", text: EDIT_WORDS.noColumns }]
            : [...added, {}].flatMap((a, i): Field[] => [
                { kind: "text", name: `a${i + 1}_column`, label: EDIT_WORDS.column(i + 1), value: str((a as Record<string, unknown>)["column"]) },
                { kind: "text", name: `a${i + 1}_as`, label: EDIT_WORDS.nameIt(i + 1), value: str((a as Record<string, unknown>)["as"]) },
              ]);
      return {
        words: null,
        fields: [
          { kind: "text", name: "s_label", label: L.stepName, value: node.label },
          { kind: "select", name: "s_left", label: L.leftTable, value: str(c["left"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...tables] },
          { kind: "select", name: "s_right", label: L.rightTable, value: str(c["right"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...tables] },
          ...keyField("s_left_key", L.leftKey, str(c["left_key"]), sides.left),
          ...keyField("s_right_key", L.rightKey, str(c["right_key"]), sides.right),
          { kind: "select", name: "s_normalise", label: L.normaliseBoth, value: str(c["normalise"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...TEXT_ADAPTERS.map((a) => ({ value: a, label: a }))] },
          { kind: "radios", name: "s_how", label: EDIT_WORDS.how, value: str(c["how"]), options: [{ value: "inner", label: EDIT_WORDS.howInner }, { value: "left", label: EDIT_WORDS.howLeft }] },
          { kind: "legend", text: EDIT_WORDS.bringAcross },
          ...takes,
        ],
      };
    }
    case "sql": {
      const inputs = new Set(list(c["inputs"]).map(str));
      return {
        words: null,
        fields: [
          { kind: "text", name: "s_label", label: L.stepName, value: node.label },
          { kind: "legend", text: L.tablesItReads },
          ...tables.map((t): Field => ({ kind: "check", name: `u_${t.value}`, label: t.label, checked: inputs.has(t.value) })),
          { kind: "textarea", name: "s_select", label: EDIT_WORDS.sqlLabel, value: str(c["select"]), hint: EDIT_WORDS.sqlHint },
          { kind: "text", name: "s_summary", label: EDIT_WORDS.summaryLabel, value: str(c["summary"]) },
        ],
      };
    }
    case "fuzzy_match": {
      const compare = list(c["compare"]).filter(isObject);
      const blocks = list(c["block_on"]).filter(isObject);
      const same = isObject(c["same_as"]) ? c["same_as"] : {};
      const items = [{ value: "", label: EDIT_WORDS.noneChosen }, ...(refs ?? []).map((r) => ({ value: r, label: r }))];
      // P.A: each column is chosen from its own table's columns where they are known (a sentence where withheld, a field only where unread).
      const pairRows = (prefix: string, rowsIn: Record<string, unknown>[], methods: Record<string, string>, legend: string): Field[] => [
        { kind: "legend", text: legend },
        ...[...rowsIn, {}].flatMap((r, i): Field[] => [
          ...keyField(`${prefix}${i + 1}_left`, `Left column ${i + 1}`, str((r as Record<string, unknown>)["left"]), sides.left),
          ...keyField(`${prefix}${i + 1}_right`, `Right column ${i + 1}`, str((r as Record<string, unknown>)["right"]), sides.right),
          { kind: "select", name: `${prefix}${i + 1}_method`, label: prefix === "cmp" ? `Compared by ${i + 1}` : `Pairs agree on ${i + 1}`, value: str((r as Record<string, unknown>)["method"]), options: Object.entries(methods).map(([v, w]) => ({ value: v, label: w })) },
        ]),
      ];
      const added = list(c["add"]).filter(isObject);
      return {
        words: EDIT_WORDS.fuzzyWrites,
        fields: [
          { kind: "text", name: "s_label", label: L.stepName, value: node.label },
          { kind: "select", name: "s_left", label: L.leftTable, value: str(c["left"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...tables] },
          { kind: "select", name: "s_right", label: L.rightTable, value: str(c["right"]), options: [{ value: "", label: EDIT_WORDS.noneChosen }, ...tables] },
          ...pairRows("cmp", compare, FUZZY_METHODS, L.comparisons),
          ...pairRows("blk", blocks, FUZZY_BLOCKS, L.blocking),
          { kind: "text", name: "s_threshold", label: L.threshold, value: str(c["threshold"]), hint: THRESHOLD_HINT },
          ...(str(c["threshold"]) !== "" && thresholdSaid(c["threshold"]) !== str(c["threshold"]) ? [{ kind: "words", text: `${L.threshold}: ${thresholdSaid(c["threshold"])}` } as Field] : []),
          { kind: "words", text: MATCH_MADE_BY },
          ...(library === undefined ? [] : [{ kind: "words", text: MATCH_LIBRARY_SAID(library) } as Field]),
          { kind: "legend", text: L.bringAcross },
          ...[...added, {}].flatMap((a, i): Field[] => [
            ...keyField(`a${i + 1}_column`, EDIT_WORDS.column(i + 1), str((a as Record<string, unknown>)["column"]), sides.right),
            { kind: "text", name: `a${i + 1}_as`, label: EDIT_WORDS.nameIt(i + 1), value: str((a as Record<string, unknown>)["as"]) },
          ]),
          { kind: "legend", text: L.sameAs },
          { kind: "select", name: "s_same_left", label: L.leftElement, value: str(same["left"]), options: items },
          { kind: "select", name: "s_same_right", label: L.matchedElement, value: str(same["right"]), options: items },
        ],
      };
    }
    case "union": {
      const inputs = new Set(list(c["inputs"]).map(str));
      return {
        words: null,
        fields: [
          { kind: "text", name: "s_label", label: L.stepName, value: node.label },
          { kind: "legend", text: L.tablesToStack },
          ...tables.map((t): Field => ({ kind: "check", name: `u_${t.value}`, label: t.label, checked: inputs.has(t.value) })),
        ],
      };
    }
    default:
      return { words: EDIT_WORDS.noSettings, fields: [] };
  }
}

interface At {
  conduit: Conduit;
  datasetId: string;
  pipelineId: string;
  /** The pipeline as the Conduit's own read answered it: its name, status and graph. */
  body: Record<string, unknown>;
  name: string;
  here: string;
  /** The dataset the pipeline loads into, by name: the canvas's end box (slice IS4g2a). */
  datasetName: string;
  /** The Map step a GET asks for (`&view=map&item=<ref>`, slice IS4m1a), or `null`. */
  mapAsked: MapState | null;
  /** The Sources and Load rules pages of this tree, where the steps with nothing to set here are set (dfl 009). */
  sourcesPath?: string | undefined;
  loadRulesPath?: string | undefined;
}

/** A canvas box's key as the tail of an HTML id, as `pipelineCanvasWords.ts` makes it. */
const slugOf = (key: string): string => key.replace(/[^A-Za-z0-9_-]/g, "-");

/**
 * The editor's one error summary (dfl 021): a change refused (the Conduit's words, then the editor's notice), then what the save gate
 * refuses, each a link. A line naming a box in quotes ("step 'Derive': …", "source 'Intelligence reports' …", the gate's own form)
 * links to that box: on the canvas in Expert (`#box-…`, the canvas's own ids), to its entry in the steps list in Guided. A line naming
 * none links to the drawing in Expert, the editor's forms in Guided. Matched on the label, then the id; nothing is guessed past that.
 */
function summaryOf(view: EditView, graph: Graph, side: boolean): { text: string; href: string }[] {
  const nodes = graph.nodes ?? [];
  const hrefOf = (line: string): string => {
    const named = /'([^']+)'/.exec(line)?.[1];
    const n = named === undefined ? undefined : (nodes.find((m) => m.label === named) ?? nodes.find((m) => m.id === named));
    if (n === undefined) return side ? "#pipeline-drawing" : "#editor";
    return side ? `#box-${slugOf(`${n.kind === "load" ? "end" : "step"}:${n.id}`)}` : `#edit-${slugOf(`step:${n.id}`)}`;
  };
  const lines = [...view.problems, ...(view.notice !== null ? [view.notice] : []), ...(view.gate.kind === "list" ? view.gate.problems : [])];
  return lines.map((text) => ({ text, href: view.renameRefusal !== null && text === view.renameRefusal ? "#pipeline-name" : hrefOf(text) }));
}

/** The editor: the working copy read back, the action applied, the gate asked, the page drawn; or the save, or a refusal. */
export async function editorPage(req: Request, at: At, posted: boolean): Promise<EditorAnswer> {
  const form = (posted ? req.body : {}) as Record<string, unknown>;
  // The editor's mode (0.7.5 group 1): the address on a GET, the form's own field on a post; anything else is the default, guided.
  const modeNamed = str(posted ? form["mode"] : req.query["mode"]);
  const mode: EditView["mode"] = modeNamed === "expert" ? "expert" : "guided";
  // The Pipeline editor leaf opens in Expert (dfl 006: the canvas as the editor, the prototype's one editor) without it counting as the
  // person's own choice: their kept preference is not overwritten by following the menu, and the page does not move itself.
  const fromMenu = !posted && str(req.query["from"]) === "menu";
  const chosen = (modeNamed === "expert" || modeNamed === "guided") && !fromMenu;
  const stored = JSON.stringify(at.body["pipeline"] ?? { nodes: [], edges: [] });
  const working = posted ? readWorking(form["working"]) : readWorking(stored);
  const baseOk = posted ? readWorking(form["base"]) !== undefined : true;
  if (working === undefined || !baseOk) return { kind: "tampered" };
  const base = posted ? (form["base"] as string) : stored;
  const changesIn = posted ? Number(str(form["changes"])) : 0;
  const changes = Number.isInteger(changesIn) && changesIn >= 0 && changesIn < 100_000 ? changesIn : 0;
  const action = posted ? str(form["action"]) : "";
  const where = { datasetId: at.datasetId, pipelineId: at.pipelineId };
  // The template, carried beside the graph and re-read as it is (slice IS4c3).
  const storedTemplate = JSON.stringify(templateIn(at.body));
  const template = posted ? readTemplate(form["template"] ?? storedTemplate) : readTemplate(storedTemplate);
  const baseTemplate = posted ? str(form["baseTemplate"]) || storedTemplate : storedTemplate;
  if (template === undefined || readTemplate(baseTemplate) === undefined) return { kind: "tampered" };
  // The columns ignored (slice IS4m1a), carried beside the template and re-read as it is.
  const storedUnmapped = JSON.stringify(Array.isArray(at.body["unmapped_fields"]) ? at.body["unmapped_fields"] : []);
  // D-254 (p50): the boxes folded to their title row, carried; a toggle flips one. Only keys of the page's own boxes are kept.
  let foldFocus: string | null = null;
  const foldedKeys = new Set(posted && typeof form["collapsed"] === "string" ? form["collapsed"].split(",").filter((k) => /^(step|item|link):[A-Za-z0-9_.-]+$/.test(k)) : []);
  let unmapped = readUnmapped(posted && typeof form["unmapped"] === "string" ? form["unmapped"] : storedUnmapped);
  if (unmapped === undefined) return { kind: "tampered" };
  let mapState: MapState | null = posted ? mapCarried(form) : at.mapAsked;
  let mapSaid: string | null = null;
  const model = await modelOf(at.conduit, at.datasetId);
  let targeted: TargetEdit = { template, changed: false, notice: null, open: null };

  const rights = (await rightsOf(at.conduit)) ?? [];
  // The right decides only what is offered (slice IS4h); the Conduit decides what is saved, and a forged post is sent.
  const expert = rights.includes(EXPERT_RIGHT);
  let sqlCheck: EditView["sqlCheck"] = null;
  const sourcesRead = await sourcesOf(at.conduit, at.datasetId, rights);
  const sources: Source[] | null = Array.isArray(sourcesRead) ? sourcesRead : null;
  // The draft's own file and the dataset's sources: how a source box with no `source_id` finds its registered source (dfl 019).
  const draftFiles = { file: typeof at.body["source_location"] === "string" ? (at.body["source_location"] as string) : "", sources };

  let edited: Edited = { graph: working, changed: false, notice: null, open: null, refused: false };
  let problems: string[] = [];
  let lists: OfferedList[] | null = null;
  const openedLookup = (id: string): boolean => (working.nodes ?? []).find((n) => n.id === id)?.kind === "lookup";
  let savedBase = base;
  // An item whose choice is not made is never saved with one made for the person (slice IS4g2c): the save is refused in words.
  const unchosen = template.entities.filter((e) => !["reference", "reference_only", "create"].includes(str((e as { on_match?: unknown }).on_match)));
  // Finish and return to the dataset map (dfl 006; the prototype's): the same save, through the same gates, then the map with this
  // pipeline chosen; refused in the same words as Save.
  const saving = action === "save" || action === "finish";
  let renamed: string | null = null;
  let renameRefusal: string | null = null;
  // D-205 (ADR-140 Amendment 23b): an accepted suggestion in the working copy, carried until the save names it; read strictly.
  let via = posted && form["via"] === APPLIED_VIA ? APPLIED_VIA : "";
  let suggested: Suggested | null = null;
  let suggestWords: string | null = null;
  if (action === "rename") {
    // 0.7.6 item 8.21p: 8.21's rename, as the person; the working pipeline is carried on, never saved by it.
    const said = await renamePipeline(at.conduit, where, str(form["label"]));
    if (said.kind === "renamed") {
      renamed = said.label;
      edited = { ...edited, said: EDIT_WORDS.rename.done(said.label) };
    } else {
      renameRefusal = said.words;
      edited = { ...edited, notice: said.words, refused: true };
    }
  } else if (action === "suggest" || action === "suggest-accept" || action === "suggest-close") {
    // v9's "Use the suggested mapping" (D-205): pressed, its before and after are drawn and nothing changes; Accept applies it as one
    // change of the working copy, only when what is worked out again is what was shown; Not now changes nothing. The reads are the
    // person's; the right gates only what is offered, as Rename's does, and the Conduit decides the save.
    if (!rights.includes("edit_pipelines")) {
      edited = { ...edited, notice: SUGGEST_WORDS.needsRight, refused: true };
    } else if (action !== "suggest-close") {
      suggested = await suggestedPipelineOf(at.conduit, where, { template: template as unknown as MapTemplate, unmapped, model });
      if (action === "suggest-accept") {
        const shown = readTemplate(str(form["suggested"]) || "null");
        if (suggested.kind !== "suggested" || suggested.applied.length === 0) {
          edited = { ...edited, notice: suggested.kind === "refused" ? SUGGEST_WORDS.refused : suggested.kind === "failed" ? SUGGEST_WORDS.failed : SUGGEST_WORDS.nothing, refused: true };
        } else if (shown === undefined || canonical(shown) !== canonical(suggested.after)) {
          suggestWords = SUGGEST_WORDS.notShown;
          edited = { ...edited, notice: SUGGEST_WORDS.notShown, refused: true };
        } else {
          targeted = { template: suggested.after as unknown as typeof template, changed: true, notice: null, open: null };
          via = APPLIED_VIA;
          edited = { ...edited, said: SUGGEST_WORDS.applied(suggested.applied.length) };
          suggested = null;
        }
      }
    }
  } else if (saving && unchosen.length > 0) {
    problems = unchosen.map((e) => TARGET_WORDS.choiceMissing(e.ref));
  } else if (saving) {
    const said = await savePipeline(at.conduit, where, working, base, { now: template, base: baseTemplate, unmapped, ...(via === "" ? {} : { via }) });
    if (said.kind === "saved") return { kind: "saved", location: action === "finish" ? mapBackOf(at) : `${at.here}&saved=1` };
    problems = said.kind === "stepsOnly" ? [TARGET_WORDS.stepsSavedOnly, ...said.problems] : said.problems;
    // The steps are stored now: what the next save is held to is what this one wrote.
    if (said.kind === "stepsOnly") savedBase = JSON.stringify(working);
  } else if (MAP_ACTION.test(action)) {
    // The Map step (slice IS4m1a): its reads are the person's, made for the action that needs them.
    const columns = await mapColumnsOf(at.conduit, where);
    const catalogue = /^(mapadapter|bind|use|bindhere|drop):/.test(action) ? await catalogueOf(at.conduit) : null;
    const done = mapActionOf(action, form, { template: template as MapTemplate, unmapped, state: mapState, model, columns: Array.isArray(columns) ? columns : null, catalogue });
    if (done !== null) {
      targeted = { template: done.template as unknown as typeof template, changed: done.changed, notice: done.notice, open: null };
      unmapped = done.unmapped;
      mapState = done.state;
      mapSaid = done.said ?? null;
    }
  } else if (action === "add" && typeof form["add"] === "string" && form["add"].startsWith("item:")) {
    targeted = addTargetItem(template, form["add"].slice(5), model);
    if (targeted.changed) {
      const now = writesSomething(template) ? "" : ` ${TARGET_WORDS.nowWrites}`;
      edited = { ...edited, said: `${EDIT_WORDS.addedAlone(withArticle(form["add"].slice(5)))}${now}` };
    }
  } else if (action === "add" && form["add"] === "link") {
    targeted = chooseLink(template, form["link_from"], form["link_to"], model);
  } else if (action === "addlink") {
    targeted = addTargetLink(template, form["link_from"], form["link_to"], form["link_type"], model);
    if (targeted.changed) edited = { ...edited, said: TARGET_WORDS.linked(str(form["link_type"]), str(form["link_from"]), str(form["link_to"])) };
  } else if (action.startsWith("open:item:") || action.startsWith("open:link:")) {
    const which = action.slice(5);
    const known = which.startsWith("item:") ? template.entities.some((e) => e.ref === which.slice(5)) : Number(which.slice(5)) < template.edges.length;
    targeted = known ? { ...targeted, open: which } : { ...targeted, notice: TARGET_WORDS.notInTemplate };
  } else if (action.startsWith("apply-item:")) {
    targeted = applyItem(template, action.slice(11), form, model);
  } else if (action.startsWith("remove-item:") || action.startsWith("remove-link:")) {
    targeted = removeTarget(template, action.slice(7));
    if (targeted.changed) edited = { ...edited, said: EDIT_WORDS.removed(targetName(template, action.slice(7))) };
  } else if (action === "line" && form["to"] === "targets" && str(form["from_column"]) !== "") {
    // A column's line into an item (dfl 017): the line as below, then the item's Match on field bound to the column through the
    // Map step's own bind, with its adapter; any refusal changes nothing.
    const column = str(form["from_column"]);
    const ref = str(form["to_item"]);
    const line = lineIntoTargets(working, str(form["from"]));
    const item = template.entities.find((e) => e.ref === ref);
    const matchOn = str((item as { match_on?: unknown } | undefined)?.match_on);
    const refuse = (words: string): void => void (edited = { ...edited, notice: words, refused: true });
    if (line.refused) refuse(line.words);
    else if (ref === "") refuse(TARGET_WORDS.whichItem);
    else if (item === undefined) refuse(TARGET_WORDS.notInTemplate);
    else if (!((await knownColumnsOf(at.conduit, where, working as Graph, str(form["from"]), draftFiles)) ?? []).includes(column)) refuse(EDIT_WORDS.noSuchColumn(nameIn(working as Graph, str(form["from"])), column));
    else if (matchOn === "") refuse(TARGET_WORDS.matchOnFirst(ref));
    else {
      const columns = await mapColumnsOf(at.conduit, where);
      const state: MapState = { target: { kind: "item", ref }, row: mapState?.row ?? 0, field: null, adapter: null, held: column };
      const done = mapActionOf(`bindhere:${matchOn}`, {}, { template: template as MapTemplate, unmapped, state, model, columns: Array.isArray(columns) ? columns : null, catalogue: await catalogueOf(at.conduit) });
      if (done === null || !done.changed) refuse(done?.notice ?? TARGET_WORDS.notInTemplate);
      else {
        targeted = { template: done.template as unknown as typeof template, changed: true, notice: null, open: null };
        unmapped = done.unmapped;
        edited = { ...edited, said: TARGET_WORDS.matchedOn(ref, matchOn, column) };
      }
    }
  } else if (action === "line" && form["to"] === "targets") {
    const line = lineIntoTargets(working, str(form["from"]));
    edited = line.refused ? { ...edited, notice: line.words, refused: true } : { ...edited, said: line.words };
  } else if (action === "add") {
    edited = addTo(working, form["add"], form["reads"], sources, form["reads2"]);
    if (edited.changed) edited = { ...edited, said: addedWords(working, edited.graph as Graph, form) };
  } else if (action === "line") {
    // A line from a column's dot (dfl 017) carries `from_column`: a column the box has, or nothing changes; then the line, and the
    // column set on the step it feeds where that step reads one column.
    const column = str(form["from_column"]);
    const fromName = nameIn(working as Graph, str(form["from"]));
    const known = column === "" ? null : await knownColumnsOf(at.conduit, where, working as Graph, str(form["from"]), draftFiles);
    if (column !== "" && !(known ?? []).includes(column)) {
      edited = { ...edited, notice: EDIT_WORDS.noSuchColumn(fromName, column), refused: true };
    } else {
      edited = lineTo(working, form["from"], form["to"], form["side"]);
      const toName = nameIn(working as Graph, str(form["to"]));
      if (edited.changed && column !== "") {
        const into = columnInto(edited.graph, str(form["to"]), column);
        edited = into.set
          ? { ...edited, graph: into.graph, said: EDIT_WORDS.readsColumn(toName, fromName, column) }
          : { ...edited, said: `${edited.said ?? EDIT_WORDS.lined(fromName, toName)} ${EDIT_WORDS.setColumnsInSettings}` };
      }
      if (edited.changed && edited.said === undefined) edited = { ...edited, said: EDIT_WORDS.lined(fromName, toName) };
    }
  } else if (action.startsWith("unline:")) {
    const [to = "", from = ""] = action.slice(7).split(":");
    edited = unlineFrom(working, to, from);
    if (edited.changed) edited = { ...edited, said: EDIT_WORDS.unlined(nameIn(working as Graph, from), nameIn(working as Graph, to)) };
  } else if (action.startsWith("sql:")) {
    edited = editAsSql(working, action.slice(4));
  } else if (action.startsWith("sqlcheck:")) {
    // The SQL step's form applied to the copy first, so that the check judges what the person typed; then the check, saving nothing.
    const id = action.slice(9);
    edited = applyTo(working, id, form, null);
    if (!edited.refused) {
      const said = await sqlCheckOf(at.conduit, where, edited.graph, id);
      sqlCheck = "problems" in said ? { problems: said.problems, clean: said.problems.length === 0, refused: null } : { problems: [], clean: false, refused: said.refused };
    }
  } else if (action.startsWith("toggle:")) {
    // A view state, not a change: the working copy and the count of changes are as they were.
    const key = action.slice(7);
    const known = new Set<string>([
      ...(working.nodes ?? []).map((n) => `step:` + n.id),
      ...template.entities.map((_, i) => `item:` + String(i + 1)),
      ...template.edges.map((_, i) => `link:` + String(i + 1)),
    ]).has(key);
    if (known) {
      if (foldedKeys.has(key)) foldedKeys.delete(key);
      else foldedKeys.add(key);
      foldFocus = key;
    }
  } else if (action === "foldall") {
    // v9.2 (hand-off 097 point 3): every box folds, or, when every box the drawing draws is folded already, every box opens (the editor
    // list's entries with them, D-254's, the steps the drawing does not draw among them). A view state, as a toggle.
    const items = [...template.entities.map((_, i) => `item:` + String(i + 1)), ...template.edges.map((_, i) => `link:` + String(i + 1))];
    const drawnKeys = [...(working.nodes ?? []).filter((n) => n.kind !== "load" && !pipelineCanvas.FOLDED_KINDS.includes(n.kind)).map((n) => `step:` + n.id), ...items];
    const allKeys = [...(working.nodes ?? []).map((n) => `step:` + n.id), ...items];
    const anyOpen = drawnKeys.some((k) => !foldedKeys.has(k));
    for (const k of allKeys) {
      if (anyOpen) foldedKeys.add(k);
      else foldedKeys.delete(k);
    }
    foldFocus = "all";
  } else if (action.startsWith("open:")) {
    const id = action.slice(5);
    edited = (working.nodes ?? []).some((n) => n.id === id) ? { ...edited, open: id } : { ...edited, notice: EDIT_WORDS.notInCopy, refused: true };
  } else if (action.startsWith("apply:")) {
    const id = action.slice(6);
    if (openedLookup(id)) lists = await offeredOf(at.conduit, at.datasetId);
    edited = applyTo(working, id, form, lists);
  } else if (action.startsWith("remove:")) {
    edited = removeFrom(working, action.slice(7));
    if (edited.changed) edited = { ...edited, said: EDIT_WORDS.removed(nameIn(working as Graph, action.slice(7))) };
  } else if (posted) {
    edited = { ...edited, notice: EDIT_WORDS.notOffered(EDIT_WORDS.addLabel), refused: true };
  }
  const graph = edited.graph as Graph;
  const open = edited.open === null ? null : (graph.nodes ?? []).find((n) => n.id === edited.open) ?? null;
  if (open?.kind === "lookup" && lists === null) lists = await offeredOf(at.conduit, at.datasetId);
  const gate = await gateOf(at.conduit, where, edited.graph);
  // The chosen step's preview, of the working copy the person is editing, never the saved pipeline (batch 1, slice 17).
  const preview = open === null ? null : await previewOf(at.conduit, where, { pipeline: edited.graph }, { at: "step", id: open.id });
  const total = changes + (edited.changed ? 1 : 0) + (targeted.changed ? 1 : 0);
  const kept = targeted.template;
  const named = (ref: string): string => kept.entities.find((e) => e.ref === ref)?.ref ?? ref;
  const openTarget = targeted.open;
  const openItem = openTarget?.startsWith("item:") ? kept.entities.find((e) => e.ref === openTarget.slice(5)) : undefined;
  const openLink = openTarget?.startsWith("link:") ? kept.edges[Number(openTarget.slice(5))] : undefined;
  const classes = ["person", "object", "location", "event", "organisation"];
  const targets: TargetsView = {
    table: TARGET_WORDS.table(tableName(edited.graph)),
    writesNothing: !writesSomething(kept),
    things: [
      ...kept.entities.map((e, i) => ({ heading: TARGET_WORDS.item(i + 1), kind: TARGET_WORDS.itemKind, name: `${e.type} ${e.ref}`, action: `open:item:${e.ref}`, slug: slugOf(`item:${i + 1}`), toggle: `item:${i + 1}`, folded: foldedKeys.has(`item:${i + 1}`) })),
      ...kept.edges.map((l, i) => ({ heading: TARGET_WORDS.link(i + 1), kind: TARGET_WORDS.linkKind, name: TARGET_WORDS.linkFromTo(l.type, named(l.from), named(l.to)), action: `open:link:${i}`, slug: slugOf(`link:${i + 1}`), toggle: `link:${i + 1}`, folded: foldedKeys.has(`link:${i + 1}`) })),
    ],
    types:
      model === null
        ? null
        : classes
            .map((c) => ({ group: c[0]?.toUpperCase() + c.slice(1), options: model.types.filter((t) => t.pole_class.toLowerCase() === c).map((t) => ({ value: `item:${t.name}`, label: t.name })) }))
            .filter((g) => g.options.length > 0),
    typesWords: model === null ? TARGET_WORDS.modelUnreadable : null,
    items: kept.entities.map((e) => ({ value: e.ref, label: `${e.ref} (${e.type})` })),
    open:
      openItem !== undefined
        ? {
            kind: "item",
            ref: openItem.ref,
            heading: EDIT_WORDS.settingsHeading(openItem.ref),
            name: openItem.ref,
            type: openItem.type,
            poleClass: openItem.pole_class,
            choice: str(openItem.on_match),
            matchOn: str(openItem.match_on),
            findable: model?.types.find((t) => t.name === openItem.type)?.findable ?? [],
          }
        : openLink !== undefined
          ? { kind: "link", index: Number(openTarget?.slice(5)), heading: EDIT_WORDS.settingsHeading(openLink.type), type: openLink.type, from: openLink.from, to: openLink.to }
          : null,
    newLink:
      targeted.newLink === undefined
        ? null
        : { ...targeted.newLink, fromName: named(targeted.newLink.from), toName: named(targeted.newLink.to) },
    template: JSON.stringify(kept),
    baseTemplate,
  };

  const drawn = readPipeline({ ...at.body, pipeline: graph }, at.datasetId, at.pipelineId);
  const steps = drawn === "refused" || drawn === "unreadable" ? [] : (drawn.drawing?.steps ?? []).map((s) => ({ ...s, action: `open:${s.id}`, slug: slugOf(`step:${s.id}`), toggle: `step:${s.id}`, folded: foldedKeys.has(`step:${s.id}`) }));
  // The boxes a new step may read: a source, or a step (React's `addStagingStep` reads one of these and nothing else).
  const boxes = (graph.nodes ?? []).filter((n) => n.kind === "source" || ["lookup", "join", "filter", "derive", "union", "dedupe", "sql", "fuzzy_match"].includes(n.kind));
  // A Join's key selects list each side's columns, read as the person may read them (the staging preview, or the sample).
  const sides: { left?: Columns; right?: Columns } = {};
  if (open?.kind === "join" || open?.kind === "fuzzy_match") {
    for (const side of ["left", "right"] as const) {
      const box = str(open.config?.[side]);
      if (box !== "") sides[side] = await columnsOf(at.conduit, where, edited.graph, box);
    }
  }
  // An expert step, for a person without the right: read whole and read-only, in the drawer's own words (IS4b's), with no form.
  const readOnly = open !== null && (EXPERT as readonly string[]).includes(open.kind) && !expert;
  const fields =
    open === null
      ? null
      : readOnly
        ? { words: EDIT_WORDS.expertReadOnly, fields: readOnlyFields(at, graph, open.id) }
        : fieldsOf(open, graph, lists, sides, targeted.template.entities.map((e) => e.ref), open.kind === "fuzzy_match" ? await libraryOf(at.conduit, at.datasetId) : undefined);
  const view: EditView = {
    heading: EDIT_WORDS.heading(renamed ?? at.name),
    // 0.7.6 item 8.21p: the name as it stands after a rename, and Rename offered by right (the route decides all the same).
    name: renamed,
    renameOffered: rights.includes("edit_pipelines"),
    renameRefusal,
    suggestOffered: rights.includes("edit_pipelines"),
    suggestion: suggested === null ? null : comparisonOf(template as unknown as MapTemplate, suggested, steps.map((s) => (s.heading + " " + s.name).trim()), suggestWords),
    via,
    // v9's Edit as SQL (UX06): the existing `sql:<box>` action, on the open box, else on the last step drawn, else on the last source.
    sqlAction: ((): string | null => {
      if (!expert || mode !== "expert") return null;
      if (open !== null) return open.kind === "fuzzy_match" ? null : "sql:" + open.id;
      // The box nothing else reads (the last transformation, as the canvas draws it), never a fuzzy match (no SQL beside it); else a source.
      const nodes = (edited.graph.nodes ?? []) as { id: string; kind: string }[];
      const readBy = new Set(((edited.graph.edges ?? []) as { source: string; target: string }[]).filter((e) => nodes.some((n) => n.id === e.target && n.kind !== "map" && n.kind !== "load")).map((e) => e.source));
      const stagings = nodes.filter((n) => ["lookup", "join", "filter", "derive", "union", "dedupe", "sql"].includes(n.kind));
      const pick = [...stagings].reverse().find((n) => !readBy.has(n.id)) ?? stagings[stagings.length - 1] ?? [...nodes].reverse().find((n) => n.kind === "source");
      return pick === undefined ? null : "sql:" + pick.id;
    })(),
    backToMapHref: mapBackOf(at),
    notSaved: EDIT_WORDS.notSaved(total),
    working: JSON.stringify(edited.graph),
    base: savedBase,
    changes: total,
    gate,
    notice: edited.notice ?? targeted.notice,
    problems,
    steps,
    add: {
      sources: sources === null ? null : sources.map((s) => ({ value: `source:${s.id}`, label: s.name })),
      sourcesWords: sourcesRead === null ? EDIT_WORDS.sourcesNeedRight : sourcesRead === "failed" ? EDIT_WORDS.sourcesUnreadable : null,
      // The expert steps: a fuzzy match offered to a holder alone; an SQL step is reached by Edit as SQL on a box (O5 (a)).
      steps: SETTABLE.filter((k) => k !== "sql" && (k !== "fuzzy_match" || expert)).map((k) => ({ value: `step:${k}`, label: KIND_NAMES[k] ?? k })),
    },
    reads: boxes.map((n) => ({ value: n.id, label: `${n.label || n.id} (${KIND_NAMES[n.kind] ?? n.kind})` })),
    open:
      open === null || fields === null
        ? null
        : {
            id: open.id,
            heading: EDIT_WORDS.settingsHeading(open.label || open.id),
            fields: fields.fields,
            settable: SETTABLE.includes(open.kind as (typeof SETTABLE)[number]) && !readOnly,
            removable: !readOnly,
            editAsSql: expert && open.kind !== "fuzzy_match",
            checkSql: expert && open.kind === "sql",
            words: fields.words,
            lines: linesInto(edited.graph, open.id).map((l) => ({ ...l, action: `unline:${open.id}:${l.from}` })),
            preview: preview ?? { kind: "words", words: PREVIEW_WORDS.noPreview, alert: false },
            definitionHref: `/studio/pipelines?${new URLSearchParams({ dataset: at.datasetId, pipeline: at.pipelineId, view: "definition" }).toString()}`,
            whereSet: whereSetOf(open.kind, at, targeted.template.entities),
          },
    line: {
      from: boxes.map((n) => ({ value: n.id, label: `${n.label || n.id} (${KIND_NAMES[n.kind] ?? n.kind})` })),
      to: [
        ...boxes.filter((n) => n.kind !== "source").map((n) => ({ value: n.id, label: `${n.label || n.id} (${KIND_NAMES[n.kind] ?? n.kind})` })),
        { value: "targets", label: TARGET_WORDS.intoTargets },
      ],
    },
    targets,
    actions: actionsView(rights, typeof at.body["version"] === "number" ? (at.body["version"] as number) : 0, { changes: total, writesNothing: writesSomething(kept) ? null : TARGET_WORDS.writesNothing }),
    said: edited.said ?? null,
    sqlCheck,
    discardHref: at.here,
    canvas: null,
    mode,
    modeLinks: { guided: at.here + "&view=edit&mode=guided#editor", expert: at.here + "&view=edit&mode=expert#editor" },
    keep: { chosen, restoreHref: posted || chosen || fromMenu ? null : at.here + "&view=edit&mode=expert#editor" },
    unmapped: JSON.stringify(unmapped),
    collapsed: [...foldedKeys].join(","),
    foldAll: null,
    foldFocus,
    map: null,
  };
  // The Map step, when it is open (slice IS4m1a): drawn from the working copy's template, its reads made as the person.
  if (mapState !== null && !/^(save|add|addlink|line|unline:|remove|open:|apply)/.test(action)) {
    const columns = await mapColumnsOf(at.conduit, where);
    const catalogue = mapState.field !== null ? await catalogueOf(at.conduit) : null;
    const drawn = await mapViewOf(at.conduit, where, { template: kept as unknown as MapTemplate, unmapped, state: mapState, model, columns, catalogue, graph });
    view.map = drawn === "ended" ? null : drawn;
    if (view.map !== null) view.map.said = mapSaid;
    if (view.map !== null && action === "maphandling" && view.map.read === "read") view.map.handling = await handlingOf(at.conduit, where, kept as unknown as MapTemplate, mapState);
  }
  // The canvas of the working copy (slice IS4g2a): the open drawer's box chosen and, after a change, given the focus.
  const chosenKey =
    open !== null
      ? `step:${open.id}`
      : openItem !== undefined
        ? `item:${kept.entities.indexOf(openItem) + 1}`
        : openLink !== undefined
          ? `link:${Number(openTarget?.slice(5)) + 1}`
          : null;
  // Each box's columns as the person may read them (batch 1, slice 10): the pipeline's own source's sample, a registered source's
  // profile, a Join's output once both its sides are joined. A read refused or failed lists none; nothing is guessed.
  const boxColumns: Record<string, string[]> = {};
  for (const n of graph.nodes ?? []) {
    if (n.kind === "source") {
      const first = (graph.nodes ?? []).find((m) => m.kind === "source")?.id === n.id;
      // The pipeline's own profile (not a sample row, which the Map step reads and counts as its own); where it reads nothing, its
      // registered source's profile, as for every other source (dfl 016: the demo's drafts took no profile of their own).
      const own = first ? await ownProfileColumns(at.conduit, where) : null;
      const registered = registeredSourceOf(n, first, draftFiles);
      if (own !== null) {
        boxColumns[n.id] = own;
      } else if (registered !== "") {
        const named = await profileColumns(at.conduit, at.datasetId, registered);
        if (named !== null) boxColumns[n.id] = named;
      }
    } else if (n.kind === "join" && str(n.config?.["left"]) !== "" && str(n.config?.["right"]) !== "") {
      const c = await columnsOf(at.conduit, where, edited.graph, n.id);
      if (c.kind === "known") boxColumns[n.id] = c.columns;
    }
  }
  const nouns: Record<string, string> = {};
  for (const s of view.add.sources ?? []) nouns[s.value] = withArticle(s.label).replace(/^an? /, "the source ");
  for (const s of view.add.steps) nouns[s.value] = withArticle(s.label);
  for (const g of targets.types ?? []) for (const o of g.options) nouns[o.value] = withArticle(o.label);
  // What each is, for its tooltip in the palette (batch 1, slice 9).
  const tips: Record<string, string> = { link: LINK_TIP };
  for (const s of view.add.sources ?? []) tips[s.value] = SOURCE_TIP(s.label);
  for (const s of view.add.steps) tips[s.value] = STEP_TIPS[s.value.slice(5)] ?? s.label;
  for (const g of targets.types ?? []) for (const o of g.options) tips[o.value] = ITEM_TIP(o.label, g.group);
  view.canvas = canvasOf(
    { ...at.body, pipeline: graph, row_template: kept },
    {
      here: at.here,
      datasetName: at.datasetName,
      chosen: chosenKey,
      edit: { expertRight: expert, collapsed: foldedKeys, named: nouns, tips, columns: boxColumns, focus: focusAfter(action, edited, targeted, working as Graph, chosenKey), inputs: inputsOf(edited.graph as Graph), linkTypes: linkTypesOf(kept, model) },
    },
  );
  // Guided mode draws the picture with nothing to press: the same canvas without its editing module's data (the numbered list's forms are
  // the way to edit); expert mode is the canvas as the editor.
  if (view.canvas !== null && view.canvas !== "tooLarge" && mode === "guided") view.canvas = { ...view.canvas, editing: null };
  // v9.2: the bar offers to fold every box while one is open, else to unfold them.
  if (view.canvas !== null && view.canvas !== "tooLarge" && view.canvas.boxes.some((b) => b.fold !== null))
    view.foldAll = view.canvas.boxes.some((b) => b.fold !== null && !b.collapsed) ? EDIT_WORDS.foldAll : EDIT_WORDS.unfoldAll;
  // dfl 009: after a posted change the page gives the focus to what changed, with no script, in Guided and Expert alike (trial 92: it
  // went to the top of the page). A drawer opened takes it, its box still the canvas's chosen one (PC14b: only an add moves the canvas's
  // own focus, `data-focus`, which then follows). In Expert the words saying what changed do not take it: the canvas keeps its own
  // place (its module, izi's), and the drawing is above them. A plain arrival takes none.
  const drawerOpen = view.open !== null || view.targets.open !== null || view.targets.newLink !== null;
  view.focus = !posted
    ? null
    : view.problems.length > 0 || view.notice !== null
      ? "problem"
      : view.suggestion !== null
        ? "suggestion"
        : view.map !== null && MAP_ACTION.test(action)
        ? "map"
        : drawerOpen
          ? "drawer"
          : view.said !== null && mode !== "expert"
            ? "said"
            : null;
  if (view.open !== null && view.open.whereSet) view.open = { ...view.open, words: view.open.words === EDIT_WORDS.noSettings ? null : view.open.words };
  view.side = mode === "expert" && view.canvas !== null && view.canvas !== "tooLarge" && view.canvas.editing !== null;
  view.summary = summaryOf(view, edited.graph as Graph, view.side);
  // The readiness line under Finish (dfl 006), the canvas's own count; none where no canvas is drawn.
  view.readiness = view.canvas !== null && view.canvas !== "tooLarge" ? readinessOf(view.canvas) : null;
  const refused = edited.refused || problems.length > 0 || (targeted.notice !== null && !(targeted.newLink !== undefined && targeted.notice === TARGET_WORDS.noLinkType));
  return { kind: "page", status: refused ? 422 : 200, view };
}

/** Where a step with nothing to set here is set (dfl 009; trial 92: the Source and Map steps offered only Remove from the canvas). */
export interface WhereSet {
  words: string;
  link: { text: string; href: string } | null;
  /** The Map step: each item, by its reference, with the button that opens its mapping. */
  maps: { ref: string; name: string }[];
}
function whereSetOf(kind: string, at: At, entities: readonly { ref: string; type: string }[]): WhereSet | null {
  const ofDataset = (path: string | undefined, more: Record<string, string> = {}): string | null =>
    path === undefined ? null : `${path}?${new URLSearchParams({ dataset: at.datasetId, ...more }).toString()}`;
  const sources = ofDataset(at.sourcesPath);
  const rules = ofDataset(at.loadRulesPath, { pipeline: at.pipelineId });
  switch (kind) {
    case "source":
      return { words: EDIT_WORDS.whereSource, link: sources === null ? null : { text: EDIT_WORDS.sourcesLink, href: sources }, maps: [] };
    case "profile":
      return { words: EDIT_WORDS.whereProfile, link: sources === null ? null : { text: EDIT_WORDS.sourcesLink, href: sources }, maps: [] };
    case "map":
      return { words: entities.length > 0 ? EDIT_WORDS.whereMap : EDIT_WORDS.whereMapNone, link: null, maps: entities.map((e) => ({ ref: e.ref, name: `${e.type} (${e.ref})` })) };
    case "load":
      return { words: EDIT_WORDS.whereLoad, link: rules === null ? null : { text: EDIT_WORDS.loadRulesLink, href: rules }, maps: [] };
    default:
      return null;
  }
}

/** The dataset map with this pipeline chosen: Back to the dataset map, and where Finish returns (dfl 006). */
function mapBackOf(at: Pick<At, "datasetId" | "pipelineId">): string {
  return `/studio/dataset-map?${new URLSearchParams({ dataset: at.datasetId, chosen: `pipeline:${at.pipelineId}` }).toString()}#detail`;
}

/** The Map step's own actions (slice IS4m1a): `mapStep.ts`'s `mapActionOf` takes each. */
const MAP_ACTION = /^(choose:|bindhere:|drop:item:|letgo$|map:item:|map:link:|maprow:|mapfield:|mapadapter:|bind:|use:|unbind:|ignore:|unignore:|time$|mapclose$|maphandling$)/;

/** The link types the domain model allows from each item to each other (slice IS4g2c), as the link form would offer them. */
function linkTypesOf(template: Parameters<typeof chooseLink>[0], model: Parameters<typeof chooseLink>[3]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of template.entities) {
    for (const b of template.entities) {
      if (a.ref === b.ref) continue;
      out[`${a.ref}|${b.ref}`] = chooseLink(template, a.ref, b.ref, model).newLink?.types ?? [];
    }
  }
  return out;
}

/** Each step's lines, by the box each comes from, as its drawer lists them: the lines the canvas's L and Delete take. */
function inputsOf(graph: Graph): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const n of graph.nodes ?? []) {
    const lines = linesInto(graph as Parameters<typeof linesInto>[0], n.id);
    if (lines.length > 0) out[n.id] = lines.map((l) => l.from);
  }
  return out;
}

/**
 * The box to focus once the page is drawn again: the one an add just made (the step, its drawer open; or the source, whose
 * drawer is not; or the item), and none after any other action, so that a person working in a drawer keeps their place.
 */
function focusAfter(action: string, edited: Edited, targeted: TargetEdit, before: Graph, chosen: string | null): string | null {
  // A line joined or removed (slice IS4g2b): the box it goes into, whose drawer the line form opens.
  if ((action === "line" || action.startsWith("unline:")) && edited.changed) return chosen;
  if (action !== "add" || !(edited.changed || targeted.changed)) return null;
  if (chosen !== null) return chosen;
  const had = new Set((before.nodes ?? []).map((n) => n.id));
  const source = ((edited.graph as Graph).nodes ?? []).find((n) => !had.has(n.id) && n.kind === "source");
  return source === undefined ? null : `step:${source.id}`;
}

/** What an add did, in words: "Added a Filter reading Orders with suppliers.", or "Added the source Deliveries." */
function addedWords(before: Graph, after: Graph, form: Record<string, unknown>): string {
  const had = new Set((before.nodes ?? []).map((n) => n.id));
  const grown = (after.nodes ?? []).filter((n) => !had.has(n.id));
  const source = grown.find((n) => n.kind === "source");
  if (source !== undefined) return EDIT_WORDS.addedAlone(`the source ${source.label || source.id}`);
  const step = grown[0];
  const what = withArticle(step === undefined ? "step" : (KIND_NAMES[step.kind] ?? step.kind));
  return EDIT_WORDS.added(what, nameIn(before, str(form["reads"])));
}
const nameIn = (graph: Graph, id: string): string => {
  const n = (graph.nodes ?? []).find((x) => x.id === id);
  return n === undefined ? id : n.label || KIND_NAMES[n.kind] || n.kind;
};
const targetName = (template: { entities: { ref: string; type: string }[]; edges: { type: string }[] }, which: string): string =>
  which.startsWith("item:") ? `the item ${which.slice(5)}` : `the link ${template.edges[Number(which.slice(5))]?.type ?? ""}`.trim();

/** An expert step's settings, read-only, in the drawer's own rows (`pipelineWords.ts`'s `drawerOf`): its SQL as a block of code. */
function readOnlyFields(at: At, graph: Graph, id: string): Field[] {
  const view = drawerOf({ ...at.body, pipeline: graph }, { at: "step", id }, { pipelineHref: at.here, datasetName: "", loadRulesHref: undefined, anchor: "" });
  return (view?.rows ?? []).map((row): Field => (row.code ? { kind: "code", label: row.key, value: row.value } : { kind: "words", text: `${row.key}: ${row.value}` }));
}

/** Whether two graphs are one: for the tests and for a caller that compares a copy with what is stored. */
export const sameGraph = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);
