/**
 * The dataset map, drawn on the server (slice DM1; ADR-140 Amendment 23 point 8; the owner's word of 29 November 2026, reversing
 * his ruling of 20 November that the map's lines are an enhancement; `spec/09_INGEST_STUDIO.md` §1.2; Scenario DM, rows DM25 to
 * DM38). Pure: the pipelines the registry gave the person, in, and the drawing and its table, out; nothing here is a call.
 *
 * Three columns, left to right: **the sources** (each file a pipeline reads, by the file the pipeline names, and, for a reader who
 * may read the dataset's sources, by the registered source's name beside it: O13 (a)); **the pipelines** (each loading the
 * dataset, with its status in the Studio's words); and **the domain model** (each item type and link type a pipeline's row
 * template writes, items under their class, then the links). A line runs from each source to each pipeline that reads it, and
 * from each pipeline to each type it writes; **no line joins two pipelines**, stored order or not (O12 (a)). One box a source and
 * one a type, however many pipelines read or write it.
 *
 * **Nothing hidden is drawn or counted** (rules 3 and 7): the pipelines are the ones the Conduit gave this person, and every source
 * and type comes from one of them, so a pipeline they may not see adds no box and no line, and nothing says how many there are
 * besides. **Never a part of it** (rule 2): past `MAX_BOXES` the drawing is not drawn and the page says so; the table, which is
 * its twin for a reader of the drawing and with scripts off, holds every pipeline, what it reads and what it writes.
 */
import { createHash } from "node:crypto";

import { CANVAS_ZOOM_WORDS } from "./canvasZoomWords.js";
import { STATUS_WORDS, runStages } from "./datasetMapWords.js";

/** The most boxes the map draws: 150, the owner's ruling R7 of 1 December 2026 (the seeded dataset draws 65). */
export const MAX_BOXES = 150;

export const DRAWING_WORDS = {
  ...CANVAS_ZOOM_WORDS,
  // The frozen prototype's `s:mappings:3` (hand-off dfl 001, p59): the section, the panel's heading and sentence. Draft v9.1 draws no
  // "Mapped so far" (it was v9's): its words and figures went with hand-off 088 item 4.
  heading: "The dataset map",
  // The drawing scrolls in a frame of its own on a narrow window (hand-off 074): one named tab stop, as the tables have.
  scrollName: "The dataset map, scrolling",
  // One short sentence over the map (hand-off 079); the rest is the Detail panel's own text (`chooseMore`).
  caption: "Sources on the left, the domain model on the right; pipelines join them. Select anything to see it here.",
  columns: ["Sources", "Pipelines", "Domain model"] as const,
  tooLarge: `This map has more than ${MAX_BOXES} boxes, so it is not drawn: the tables below show every pipeline, what it reads and what it writes.`,
  // The map's text version (hand-off 072, the owner's D-255): one details, closed, straight under the map, holding one table and the
  // types not mapped yet; "N not mapped" above the map lands on that list.
  tablesSummary: "The map in tables",
  tableCaption: "What each pipeline reads and writes",
  tableColumns: ["Pipeline", "Reads", "Writes", "State", "Last run"] as const,
  notMappedHeading: "Not mapped yet",
  notMappedLink: (n: number): string => `${n} not mapped`,
  // The Last run column (hand-off 072 item 2): the box's own words, as a column says them.
  lastRunCell: { ran: "Ran", on: (day: string) => day, failed: "Failed", failedOn: (day: string) => `Failed ${day}`, running: "Running", notRun: "Not run", waiting: "Waiting: past its change limit", unread: "Not shown to you" },
  // The sources column grouped by source type, and the domain model column by entity kind (hand-off 071 item 4 (b), D-255).
  sourceGroups: { files: "Files", databases: "Databases", cloud: "Cloud services" },
  nothingRead: "No source recorded",
  notRecorded: "File not recorded",
  nothingWritten: "Nothing yet",
  source: "Source",
  /** 0.7.6 item 8.19p: a source's column count, as v8's box says it. */
  columnCount: (n: number): string => `${n} ${n === 1 ? "column" : "columns"}`,
  pipeline: "Pipeline",
  item: "Domain model item",
  link: "Domain model link",
  links: "Links",
  linkKind: "link",
  // The whole domain model (batch 1, slice 2; gaps rows 16 and 17; ruling R9).
  mapped: "mapped",
  notMapped: "not mapped yet",
  count: (mapped: number, of: number) => `${mapped} of ${of} types in the domain model are mapped.`,
  modelUnread: "The domain model's types could not be read just now, so only the types a pipeline writes are drawn. Try again in a few minutes.",
  // The filter on the pipelines' column (batch 1, slice 4; the design's §5.3: readable at 19 pipelines).
  filterLabel: "Show the pipelines whose name holds",
  filterButton: "Filter the pipelines",
  filtered: (shown: number, of: number, text: string) => `Showing ${shown} of the ${of} pipelines you can see: those whose name holds “${text}”.`,
  showEvery: "Show every pipeline",
  chooseHint: "Select a source, a pipeline or a type to see it here.",
  chooseMore: "Each box opens its detail here. The table below says the same.",
  lastRunOn: (day: string) => `last run ${day}`,
  lastRunFailedOn: (day: string) => `failed ${day}`,
  detailHeading: "Detail",
  // Add a pipeline (batch 1, slice 3; gaps rows 18 and 20).
  addPipeline: "Add a pipeline",
  // What the link does (hand-off 080): no route makes a draft from the map, so it goes to Connect a source, where a pipeline is created.
  addPipelineWhy: "Add a pipeline: start by connecting its source",
  // After a load (batch 1, slice 16): each pipeline's last run, in words.
  ran: "last run ran",
  failed: "last run failed",
  running: "running",
  notRun: "not run",
  // ADR-140 Amendment 31: the last run stopped past its change limit, nothing saved.
  waiting: "last run waiting: past its change limit",
  addFromSource: "Add a pipeline from this source",
  // Draft v9.1 (hand-off 080, the owner's D-263, `datasetmap-v91.html`): its words, as it says them.
  v91: {
    lede: "Sources on the left, the domain model on the right. Pipelines sit in the middle, in the order they run.",
    mapped: (mapped: number, of: number) => `${mapped} of ${of} types are mapped.`,
    notMappedLink: (n: number) => `${n} not mapped yet`,
    toolsName: "Show",
    groupSourcesBy: "Group sources by",
    groupModelBy: "Group the model by",
    type: "Type",
    kind: "Kind",
    none: "None",
    foldGroups: "Fold every group",
    openGroups: "Open every group",
    canvasName: "The dataset map. The same content is in the run order and the tables below.",
    sourcesHead: "Sources",
    pipelinesHead: "Pipelines, in run order",
    modelHead: "Domain model",
    typesCount: (n: number) => `${n} ${n === 1 ? "type" : "types"}`,
    sourceGroups: { files: "Files", filesCsv: "Files (CSV)", databases: "Databases", cloud: "Cloud services" },
    modelGroups: { people: "People and groups", places: "Places", objects: "Objects", events: "Events", links: "Links" },
    feeds: (n: number) => (n === 0 ? "feeds no pipeline yet" : `feeds ${n} ${n === 1 ? "pipeline" : "pipelines"}`),
    moreIn: (n: number) => `and ${n} more`,
    seeTable: "see the table",
    moreInStage: (n: number) => `and ${n} more in this stage`,
    runOrderLink: "run order",
    stage: (n: number) => `Stage ${n}`,
    runsFirst: "runs first, nothing waits",
    waitsFor: (n: number) => `waits for stage ${n}`,
    writes: (types: string) => `writes ${types}`,
    writesNothing: "writes nothing yet",
    draftNotRun: "draft, not run",
    notRunYet: "not run yet",
    item: "item",
    event: "event",
    link: "link",
    pipeline: "Pipeline: ",
    source: "Source: ",
    type_: "Type: ",
    runHeading: "Run order",
    runIntro: "Each pipeline appears once. A stage starts when the one above it has finished. Select a row to show it on the map.",
    runColumns: ["#", "Pipeline", "Waits for", "Last run", "State"] as const,
    stageHead: (n: number, count: number) => `Stage ${n} (${count})`,
    nothing: "nothing",
    never: "never",
    runsUnread: "Not shown to you",
    moreInStageRow: (n: number, stage: number) => `and ${n} more in stage ${stage}`,
    showAll: (n: number) => `Show all ${n}`,
    foldStages: "Fold every stage",
    openStages: "Open every stage",
    states: { deployed: "Deployed", draft: "Draft", notRun: "Not run", attention: "Needs attention" },
    notMappedSummary: (n: number) => `Not mapped yet (${n})`,
    detailHint: "Select a source, a pipeline, a type or a run-order row to see it here. Its links on the map light up and the rest fade.",
    orderUnread: "The run order could not be read just now, so the pipelines are not shown in stages. Try again in a few minutes.",
  },
  // Prototype v9.2 (hand-off 097, the owner's D-288, `studio_v9_2.html`): the run order as a list you can find in, and the groups' folds.
  v92: {
    runIntro: (n: number, stages: number) =>
      `${n} ${n === 1 ? "pipeline" : "pipelines"} in ${stages} ${stages === 1 ? "stage" : "stages"}. A stage starts when the one above it has finished. Select a pipeline to show it on the map.`,
    showName: "Show in the run order",
    show: "Show",
    all: (n: number) => `All ${n}`,
    needs: (n: number) => `Needs you ${n}`,
    deployed: (n: number) => `Deployed ${n}`,
    find: "Find a pipeline",
    needsHead: (n: number) => `Needs you (${n})`,
    draftNever: "draft, never run.",
    nothingWaits: (stage: number) => `Stage ${stage} waits for nothing from it.`,
    notRunYet: "not run yet.",
    notRunWithout: (stage: number, what: string) => `not run yet; stage ${stage} runs without its ${what}.`,
    items: (types: string) => `${types} items`,
    links: (types: string) => `${types} links`,
    itemsAndLinks: (items: string, links: string) => `${items} items and ${links} links`,
    failedOn: (when: string) => `last run failed ${when}.`,
    failed: "last run failed.",
    attention: "needs attention.",
    jumpTo: "Jump to:",
    stage: (n: number) => `Stage ${n}`,
    runsFirst: "runs first",
    after: (n: number) => `after stage ${n}`,
    pipelines: (n: number) => `${n} ${n === 1 ? "pipeline" : "pipelines"}`,
    allDeployed: "all deployed",
    drafts: (n: number) => `${n} ${n === 1 ? "draft" : "drafts"}`,
    notRun: (n: number) => `${n} not run`,
    failedCount: (n: number) => `${n} failed`,
    attentionCount: (n: number) => `${n} ${n === 1 ? "needs" : "need"} attention`,
    writesAfter: (writes: string, after: string) => `${writes} · after: ${after}`,
    runColumns: ["#", "Pipeline", "State", "Last run"] as const,
    moreDeployed: (n: number, stage: number) => `and ${n} more deployed in stage ${stage}`,
    showAll: (n: number) => `Show all ${n}`,
    failedState: "Failed",
  },
} as const;

/** How many boxes a group draws before "and N more" (hand-off 080 item 1), and how many rows a stage of the run order table shows before
 * "and N more · Show all" (item 4). The map draws every pipeline in its stage (v9.1: "The real page draws all 22 sources and pipelines"). */
export const GROUP_SHOWN = 6;
export const STAGE_SHOWN = 6;

/** A group of boxes in a column (hand-off 080 item 1): its name, its count (every box in it), the boxes drawn and how many are not. */
export interface MapGroup {
  key: string;
  name: string;
  count: number;
  boxes: MapBox[];
  more: number;
  /** Prototype v9.2 (hand-off 097 point 1): the group's id on the page (`sources-files`, `model-links`), whether it is folded, and the
   * address that turns its fold with scripts off (the module makes it a button). Set by the page, which holds the address. */
  id?: string;
  shut?: boolean;
  foldHref?: string;
}
/** A column of groups, or, grouped by None (or with no group known), one list. */
export interface MapColumn {
  count: number;
  grouped: boolean;
  groups: MapGroup[];
}
/** A stage band of the middle column (hand-off 080 item 3): its number, what it waits for, its pipelines drawn, how many are not. */
export interface MapStage {
  number: number;
  waits: string;
  boxes: MapBox[];
  more: number;
}

/** The dataset's domain model as the map draws it (its own ontology, `GET /v1/datasets/{id}/ontology`): its item types with their
 * class, and the link types a pipeline could write. */
export interface DomainModel {
  items: { type: string; pole: string }[];
  links: string[];
}

/** The link types no pipeline may write, whatever the ontology says (`pipelineEdit.linkTypesBetween`'s own list). */
const NOT_WRITTEN = new Set(["SAME_AS", "NOT_SAME_AS"]);

/** `GET /v1/datasets/{id}/ontology`'s answer as the map draws it, or `null` when it is not one. */
export function domainModelOf(json: unknown): DomainModel | null {
  if (!isObject(json) || !Array.isArray(json["entity_types"]) || !Array.isArray(json["edge_types"])) return null;
  const items = (json["entity_types"] as unknown[]).filter(isObject).map((t) => ({ type: text(t["name"]), pole: text(t["pole_class"]) })).filter((t) => t.type !== "");
  const links = (json["edge_types"] as unknown[])
    .filter(isObject)
    .filter((t) => t["system"] !== true && t["hidden"] !== true && t["basis"] !== "probabilistic" && !NOT_WRITTEN.has(text(t["name"])))
    .map((t) => text(t["name"]))
    .filter((n) => n !== "");
  return { items, links };
}

/** One pipeline as the registry gives it: what the drawing reads of it. */
export interface DrawnPipeline {
  recipe_id?: unknown;
  label?: unknown;
  status?: unknown;
  source_location?: unknown;
  pipeline?: { nodes?: { id: string; kind: string; label?: string; config?: Record<string, unknown> }[] } | null;
  row_template?: unknown;
}

export interface MapBox {
  key: string;
  /** The key as the tail of the box's HTML id (`box-<slug>`), which the detail panel's Close goes back to (slice DM2). */
  slug: string;
  href: string;
  title: string;
  lines: [string, string];
  x: number;
  y: number;
  w: number;
  h: number;
  classes: string;
  /** An item type's class, as the detail panel says it (slice 2: the box's own first line also says whether it is mapped). */
  klass?: string;
  /** A source box's file as the registry holds it, for the panel's own lookups on the server; never drawn (UX07). */
  sourceFile?: string;
  /** A source box's file as a person reads it: its name, never the server's path (UX07). */
  shownFile?: string;
  /** Draft v9.1 (hand-off 080): the box's name and its second line as v9.1 says them, its kind said to a screen reader first, and a
   * pipeline's number in the run order (none where the order could not be read). */
  name?: string;
  small?: string;
  kindWords?: string;
  order?: number | null;
}
export interface MapLine {
  from: string;
  to: string;
  d: string;
  head: string;
  /** Its classes: faded when a box is chosen and the line does not touch it (slice 4). */
  classes: string;
}
export interface MapDrawing {
  width: number;
  height: number;
  headings: { x: number; text: string }[];
  boxes: MapBox[];
  lines: MapLine[];
  /** The columns' group headings (hand-off 071 item 4 (b)): the sources' types and the domain model's kinds, each over its boxes. */
  groups: { x: number; y: number; text: string }[];
  /** How many of the domain model's types a pipeline the person sees writes, of how many; absent when the model was not read. */
  count?: { mapped: number; of: number };
  /** The model's types no pipeline the person sees writes, by name, in the column's order: listed in "The map in tables". */
  notMapped: string[];
  /** Add a pipeline (slice 3): a new pipeline's Connect form, for a holder of Edit pipelines; drawn as a box and said as a link. */
  addHref: string | null;
  /** Draft v9.1 (hand-off 080): the three columns as v9.1 draws them. The pipelines' column is the run order's stages, or, where the
   * stored order could not be read, one list with no stage (`stages` null). */
  sourcesColumn: MapColumn;
  modelColumn: MapColumn;
  pipelinesColumn: { count: number; stages: MapStage[] | null; plain: MapBox[]; add: MapBox | null };
}
export interface MapTableRow {
  /** The pipeline's identifier, for the panel to match on (never drawn). */
  id: string;
  /** Its name: its label's first sentence (hand-off 072 item 3). */
  name: string;
  /** The rest of its label, its note ("Partial: a missing link here does not mean no link."), or null. */
  note: string | null;
  /** Its status in the Studio's words, and its last run as the Last run column says it (hand-off 072 item 2). */
  state: string;
  lastRun: string;
  /** What it reads, in words: each file by its name, never the server's path (UX07). */
  reads: string[];
  /** The same sources by their box keys, for the panel to match on (never drawn). */
  readKeys: string[];
  writes: string[];
}

const BOX_W = 184;
const BOX_H = 52;
const COL_W = 240;
const ROW_H = 68;
const PAD = 8;
const TOP = 36;
/** A group heading's own row in its column (hand-off 071 item 4 (b)): its baseline, then the first box of its group. */
const GROUP_H = 26;
const GROUP_BASE = 17;
/** The most characters a box's lines hold at its width less the padding (hand-off 074, 079); the full name stays in the box's name and its tooltip. */
const TITLE_MAX = 22;
const SUB_MAX = 27;
/** 0.7.6 item 8.19p: line 2 of a source box, "5 columns · OFFICIAL" as v8 draws it, when it fits; the marking is never clipped for it, so
 * a long marking is said alone (as is a source not profiled yet). */
const withColumns = (count: number | undefined, marking: string): string => {
  if (count === undefined) return marking;
  const both = `${DRAWING_WORDS.columnCount(count)} · ${marking}`;
  return both.length <= SUB_MAX ? both : marking;
};
/** Text sits this far in from a box's edge, and line 1 and line 2 sit on one baseline each in every box (hand-off 079). */
export const TEXT_PAD = 8;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const clip = (s: string, n: number): string => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
const fullName = (p: DrawnPipeline): string => (text(p.label).trim() === "" ? "Unnamed" : text(p.label));

/**
 * A pipeline's label as its name and its note (hand-off 072 item 3, the owner's D-255): the seed's labels are a name and then what the
 * reader should know ("Co-defendants (court case extract). Partial: a missing link here does not mean no link."). The name is the label
 * to its first full stop that ends a sentence (a stop, a space and a capital); the note is the rest. A label with no such stop is a name.
 */
export function labelParts(label: string): { name: string; note: string | null } {
  const found = /^(.+?[^\s.])\.\s+([A-Z][\s\S]*)$/.exec(label.trim());
  if (found === null || /\b(?:St|Mr|Mrs|Ms|Dr|No)$/.test(found[1] as string)) return { name: label.trim(), note: null };
  return { name: found[1] as string, note: (found[2] as string).trim() };
}
const nameOf = (p: DrawnPipeline): string => labelParts(fullName(p)).name;

/** A source a pipeline reads: its key (its file, or the pipeline's own node where no file is recorded) and its file. */
interface SourceOf {
  key: string;
  file: string | null;
}
/**
 * The sources a pipeline reads: each source node's file, or, for a pipeline's one source with none recorded, the pipeline's own.
 * A source with no file recorded is that pipeline's own box, said as not recorded: two such sources are never drawn as one file.
 */
function sourcesOf(p: DrawnPipeline): SourceOf[] {
  const nodes = (p.pipeline?.nodes ?? []).filter((n) => n.kind === "source");
  const found: SourceOf[] = nodes.map((n) => {
    const file = text(n.config?.["source_location"]) || (nodes.length === 1 ? text(p.source_location) : "");
    return file !== "" ? { key: fileKey(file), file } : { key: `${text(p.recipe_id)}/${n.id}`, file: null };
  });
  if (found.length === 0 && text(p.source_location) !== "") found.push({ key: fileKey(text(p.source_location)), file: text(p.source_location) });
  return found.filter((f, i) => found.findIndex((g) => g.key === f.key) === i);
}
/**
 * UX07 (the 0.7.5 pen-test triage, known issue 6): the registry holds an uploaded file's location as the server's container path
 * (`/var/lib/osprey/ingest/uploaded/<dataset>/<file>`). A person reads the file's name; the path is a source-system identifier
 * (rule 7), so it is never drawn, put in an address or an element's id. A file with a folder in it is keyed by a digest of its
 * location instead; a bare file name keeps its own name as its key, as before.
 */
export function fileKey(file: string): string {
  return file.includes("/") ? `file-${createHash("sha256").update(file).digest("hex").slice(0, 16)}` : file;
}
/** 0.7.6 item UX04: the files a pipeline reads, as the drawing keys its sources (`null` for a source with no file recorded). */
export const filesRead = (p: DrawnPipeline): (string | null)[] => sourcesOf(p).map((s) => s.file);
/** 0.7.6 item UX04: the domain model's item types a pipeline's row template writes, each once. */
export const itemTypesWritten = (p: DrawnPipeline): string[] => [...new Set(typesOf(p).items.map((i) => i.type))];
/** A file as a person reads it: its last segment. */
export const fileShown = (file: string): string => file.slice(file.lastIndexOf("/") + 1);
const fileWords = (s: SourceOf): string => (s.file === null ? DRAWING_WORDS.notRecorded : fileShown(s.file));

/** The types a pipeline's row template writes: its items' types, each with its class, and its links' types. */
function typesOf(p: DrawnPipeline): { items: { type: string; pole: string }[]; links: string[] } {
  const t = isObject(p.row_template) ? p.row_template : {};
  const items = (Array.isArray(t["entities"]) ? t["entities"] : []).filter(isObject).map((e) => ({ type: text(e["type"]), pole: text(e["pole_class"]) })).filter((e) => e.type !== "");
  const links = (Array.isArray(t["edges"]) ? t["edges"] : []).filter(isObject).map((l) => text(l["type"])).filter((l) => l !== "");
  return { items, links: [...new Set(links)] };
}

/**
 * How many of the domain model's types the pipelines write, of how many (batch 1, slice 2): the map's count, and Home's (ruling
 * R18). A type a pipeline writes that the model does not hold is not counted either way.
 */
export function typesMapped(pipelines: readonly DrawnPipeline[], model: DomainModel): { mapped: number; of: number } {
  const written = new Set<string>();
  for (const p of pipelines) {
    const t = typesOf(p);
    for (const i of t.items) written.add(i.type);
    for (const l of t.links) written.add(l);
  }
  const modelTypes = [...new Set([...model.items.map((i) => i.type), ...model.links])];
  return { mapped: modelTypes.filter((t) => written.has(t)).length, of: modelTypes.length };
}

/** The outcomes a run has (`RunRow["outcome"]`), as the map says them after a load (batch 1, slice 16). */
const WENT: Record<string, string> = {
  succeeded: DRAWING_WORDS.ran,
  failed: DRAWING_WORDS.failed,
  refused: DRAWING_WORDS.failed,
  blocked: DRAWING_WORDS.failed,
  running: DRAWING_WORDS.running,
  skipped: DRAWING_WORDS.notRun,
  missed: DRAWING_WORDS.notRun,
};
const DEPLOYED = new Set(["published", "flagged"]);

/**
 * How a pipeline's last run went, in words (slice 16): not run for one not deployed or never run; the last run's outcome for one
 * whose runs were read; nothing at all for one whose runs the person may not read, or that could not be read (never a guess).
 */
function lastRunWords(p: DrawnPipeline, runs: Record<string, { status: number; list: unknown[] | undefined }> | null): string | null {
  if (!DEPLOYED.has(text(p.status))) return DRAWING_WORDS.notRun;
  const read = runs?.[text(p.recipe_id)];
  if (read === undefined || read.list === undefined) return null;
  const last = read.list[0];
  if (!isObject(last)) return DRAWING_WORDS.notRun;
  return WENT[text(last["outcome"])] ?? null;
}

/** A file's last segment: a source with no registered name is titled by its file, not its folder. */
const baseName = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** "13 Dec": a day as the map says it, in UTC (the run's own clock), or `null` for a time that is not one. */
function dayOf(value: unknown): string | null {
  const at = typeof value === "string" ? new Date(value) : null;
  return at === null || Number.isNaN(at.getTime()) ? null : at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Line 2's last-run words for a pipeline (hand-off 079): "last run 13 Dec", "last run failed 13 Dec", "running", "not run"; `null` where it is not said. */
function lastRunShort(p: DrawnPipeline, runs: Record<string, { status: number; list: unknown[] | undefined }> | null): string | null {
  if (!DEPLOYED.has(text(p.status))) return DRAWING_WORDS.notRun;
  const read = runs?.[text(p.recipe_id)];
  if (read === undefined || read.list === undefined) return null;
  const last = read.list[0];
  if (!isObject(last)) return DRAWING_WORDS.notRun;
  const outcome = text(last["outcome"]);
  const day = dayOf(last["started_at"]);
  if (outcome === "running") return DRAWING_WORDS.running;
  if (outcome === "succeeded") return day === null ? DRAWING_WORDS.ran : DRAWING_WORDS.lastRunOn(day);
  if (outcome === "failed" || outcome === "refused" || outcome === "blocked") return day === null ? DRAWING_WORDS.failed : DRAWING_WORDS.lastRunFailedOn(day);
  if (outcome === "waiting") return DRAWING_WORDS.waiting;
  return outcome === "skipped" || outcome === "missed" ? DRAWING_WORDS.notRun : null;
}

/** The Last run column's words (hand-off 072 item 2): the box's line 2, as a column says them; "Not shown to you" for runs not read. */
function lastRunCell(p: DrawnPipeline, runs: Record<string, { status: number; list: unknown[] | undefined }> | null): string {
  const W = DRAWING_WORDS.lastRunCell;
  if (!DEPLOYED.has(text(p.status))) return W.notRun;
  const read = runs?.[text(p.recipe_id)];
  if (read === undefined || read.list === undefined) return W.unread;
  const last = read.list[0];
  if (!isObject(last)) return W.notRun;
  const outcome = text(last["outcome"]);
  const day = dayOf(last["started_at"]);
  if (outcome === "running") return W.running;
  if (outcome === "succeeded") return day === null ? W.ran : W.on(day);
  if (outcome === "failed" || outcome === "refused" || outcome === "blocked") return day === null ? W.failed : W.failedOn(day);
  if (outcome === "waiting") return W.waiting;
  return outcome === "skipped" || outcome === "missed" ? W.notRun : W.unread;
}

/** The table of the same (hand-off 072): a row a pipeline, by name, with its note, what it reads and writes, its state and its last run. */
export function mapTableOf(pipelines: readonly DrawnPipeline[], runs: Record<string, { status: number; list: unknown[] | undefined }> | null = null): MapTableRow[] {
  return [...pipelines]
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en-GB", { numeric: true, sensitivity: "base" }))
    .map((p) => {
      const { items, links } = typesOf(p);
      const sources = sourcesOf(p);
      return {
        id: text(p.recipe_id),
        ...labelParts(fullName(p)),
        state: STATUS_WORDS[text(p.status)] ?? text(p.status),
        lastRun: lastRunCell(p, runs),
        reads: sources.map(fileWords),
        readKeys: sources.map((s) => s.key),
        writes: [...new Set([...items.map((i) => i.type), ...links])],
      };
    });
}

/**
 * The drawing of the pipelines the person may see, or `"tooLarge"` past the cap, or `null` for none. `here` is the map's own
 * address with its case and dataset; `registered` names each file by its registered source's name, for a reader who may read
 * the dataset's sources, or is `null`.
 */
export function mapDrawingOf(
  pipelines: readonly DrawnPipeline[],
  at: {
    here: string;
    registered: ReadonlyMap<string, string> | null;
    model?: DomainModel | null;
    addHref?: string | null;
    chosen?: string | null;
    /** Each registered source's marking by its file (hand-off 079), for a reader of the sources; else null. */
    markings?: ReadonlyMap<string, string> | null;
    /** 0.7.6 item 8.19p: each profiled source's column count by its file, for a reader of the sources; else null. */
    columns?: ReadonlyMap<string, number> | null;
    /** Each deployed pipeline's runs, as the frame read them (slice 16): its status and its list when it was read. */
    runs?: Record<string, { status: number; list: unknown[] | undefined }> | null;
    /** Hand-off 071 item 4 (b): each registered source's kind by its file, for a reader of the sources; else null (no groups drawn). */
    kinds?: ReadonlyMap<string, string> | null;
    /** Hand-off 080: the stored order's links (each pipeline to what it runs after), for the stages; `null` where it could not be
     * read (no stages drawn), absent for none stored. */
    order?: ReadonlyMap<string, readonly string[]> | null;
    /** Hand-off 080: "Group sources by Type" (the default) or None; "Group the model by Kind" (the default) or None. */
    groupSources?: boolean;
    groupModel?: boolean;
  },
): MapDrawing | "tooLarge" | null {
  const addHref = at.addHref ?? null;
  // With no pipeline, the map is drawn all the same when it has something to show (slice 3): the sources, the model, Add a pipeline.
  if (pipelines.length === 0 && (at.registered?.size ?? 0) === 0 && (at.model === null || at.model === undefined) && addHref === null) return null;
  const sorted = [...pipelines].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "en-GB", { numeric: true, sensitivity: "base" }));
  const files: SourceOf[] = [];
  const items = new Map<string, string>();
  const links: string[] = [];
  const written = new Set<string>();
  // The whole domain model first (slice 2), then any type a pipeline writes that the model does not hold.
  for (const i of at.model?.items ?? []) if (!items.has(i.type)) items.set(i.type, i.pole);
  for (const l of at.model?.links ?? []) if (!links.includes(l)) links.push(l);
  for (const p of sorted) {
    for (const f of sourcesOf(p)) if (!files.some((g) => g.key === f.key)) files.push(f);
    const t = typesOf(p);
    for (const i of t.items) {
      written.add(i.type);
      if (!items.has(i.type)) items.set(i.type, i.pole);
    }
    for (const l of t.links) {
      written.add(l);
      if (!links.includes(l)) links.push(l);
    }
  }
  // Every registered source too (slice 3, the design's S2 and S3), after those the pipelines read: one not yet read is drawn alone.
  for (const file of [...(at.registered?.keys() ?? [])].sort((a, b) => a.localeCompare(b))) if (!files.some((g) => g.key === fileKey(file))) files.push({ key: fileKey(file), file });
  const status = (type: string): string => (written.has(type) ? DRAWING_WORDS.mapped : DRAWING_WORDS.notMapped);
  const types = [...items.entries()].sort(([a, ca], [b, cb]) => ca.toLowerCase().localeCompare(cb.toLowerCase()) || a.localeCompare(b));
  const count = files.length + sorted.length + types.length + links.length + (addHref === null ? 0 : 1);
  if (count > MAX_BOXES) return "tooLarge";
  const href = (kind: string, id: string): string => `${at.here}&chosen=${kind}:${encodeURIComponent(id)}#detail`;
  // Each column is laid out top down (hand-off 071 item 4 (b)): a group's heading takes a short row of its own, then its boxes.
  const cursor = [TOP, TOP, TOP];
  const groups: { x: number; y: number; text: string }[] = [];
  const heading = (column: number, words: string): void => {
    groups.push({ x: PAD + column * COL_W, y: (cursor[column] as number) + GROUP_BASE, text: words });
    cursor[column] = (cursor[column] as number) + GROUP_H;
  };
  const place = (column: number): { x: number; y: number } => {
    const y = cursor[column] as number;
    cursor[column] = y + ROW_H;
    return { x: PAD + column * COL_W, y };
  };
  const boxes: MapBox[] = [];
  const add = (column: number, _row: number, key: string, kind: string, id: string, title: string, lines: [string, string], cls: string): void => {
    const at0 = place(column);
    boxes.push({ key, slug: key.replace(/[^A-Za-z0-9_-]/g, "-"), href: href(kind, id), title, lines: [clip(lines[0], TITLE_MAX), clip(lines[1], SUB_MAX)], ...at0, w: BOX_W, h: BOX_H, classes: `dataset-map-drawing__box dataset-map-drawing__box--${cls}` });
  };
  const kinds = at.kinds ?? null;
  const sourceGroup = (f: SourceOf): keyof typeof DRAWING_WORDS.sourceGroups => {
    const kind = f.file === null ? "files" : (kinds?.get(f.file) ?? "files");
    return kind === "files" || kind === "json" ? "files" : kind === "sql" ? "databases" : "cloud";
  };
  const order = ["files", "databases", "cloud"] as const;
  const grouped = kinds === null ? files : order.flatMap((g) => files.filter((f) => sourceGroup(f) === g));
  let lastGroup: string | null = null;
  grouped.forEach((f, i) => {
    if (kinds !== null && sourceGroup(f) !== lastGroup) {
      lastGroup = sourceGroup(f);
      heading(0, DRAWING_WORDS.sourceGroups[sourceGroup(f)]);
    }
    const name = f.file === null ? undefined : at.registered?.get(f.file);
    const marking = f.file === null ? undefined : at.markings?.get(f.file);
    // 0.7.6 item 8.19p: v8's "5 columns · OFFICIAL"; a source not profiled yet keeps its marking alone, never "0 columns" (rule 2).
    const count = f.file === null ? undefined : at.columns?.get(f.file);
    const second = marking ?? DRAWING_WORDS.source;
    add(0, i, `source:${f.key}`, "source", f.key, name === undefined ? `${DRAWING_WORDS.source}: ${fileWords(f)}` : `${DRAWING_WORDS.source}: ${name} (${fileWords(f)})`, [name ?? baseName(fileWords(f)), withColumns(count, second)], "source");
    const box = boxes[boxes.length - 1];
    if (box !== undefined && f.file !== null) Object.assign(box, { sourceFile: f.file, shownFile: fileWords(f) });
  });
  sorted.forEach((p, i) => {
    const status = STATUS_WORDS[text(p.status)] ?? text(p.status);
    const went = lastRunWords(p, at.runs ?? null);
    const short = lastRunShort(p, at.runs ?? null);
    add(1, i, `pipeline:${text(p.recipe_id)}`, "pipeline", text(p.recipe_id), `${DRAWING_WORDS.pipeline}: ${nameOf(p)} (${status})${went === null ? "" : `, ${went}`}`, [nameOf(p), short === null ? status : `${status} · ${short}`], "pipeline");
  });
  if (addHref !== null) {
    add(1, sorted.length, "add:pipeline", "add", "pipeline", DRAWING_WORDS.addPipelineWhy, [DRAWING_WORDS.addPipeline, ""], "add");
    (boxes.at(-1) as MapBox).href = addHref;
  }
  // A type's box says whether it is mapped (slice 2) only where the whole model was read; otherwise every type drawn is written.
  const said0 = (type: string): string => (at.model ? `, ${status(type)}` : "");
  const cls = (base: string, type: string): string => (at.model && !written.has(type) ? `${base} dataset-map-drawing__box--unmapped` : base);
  const kindWords = (pole: string): string => (pole === "" ? pole : pole.charAt(0).toUpperCase() + pole.slice(1));
  let lastKind: string | null = null;
  types.forEach(([type, pole], i) => {
    if (pole.toLowerCase() !== lastKind) {
      lastKind = pole.toLowerCase();
      heading(2, kindWords(pole));
    }
    add(2, i, `type:${type}`, "type", type, `${DRAWING_WORDS.item}: ${type} (${pole})${said0(type)}`, [type, at.model ? `${pole.toLowerCase()} · ${status(type)}` : pole.toLowerCase()], cls("item", type));
    (boxes.at(-1) as MapBox).klass = pole;
  });
  if (links.length > 0) heading(2, DRAWING_WORDS.links);
  links.forEach((l, i) => add(2, types.length + i, `link:${l}`, "link", l, `${DRAWING_WORDS.link}: ${l}${said0(l)}`, [l, at.model ? `${DRAWING_WORDS.linkKind} · ${status(l)}` : DRAWING_WORDS.linkKind], cls("link", l)));

  const byKey = new Map(boxes.map((b) => [b.key, b]));
  const lines: MapLine[] = [];
  const join = (from: string, to: string): void => {
    const a = byKey.get(from);
    const b = byKey.get(to);
    if (a === undefined || b === undefined || lines.some((l) => l.from === from && l.to === to)) return;
    const [x1, y1, x2, y2] = [a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2];
    const mid = Math.round((x1 + x2) / 2);
    lines.push({ from, to, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2 - 6} ${y2}`, head: `M ${x2 - 8} ${y2 - 5} L ${x2} ${y2} L ${x2 - 8} ${y2 + 5} Z`, classes: "dataset-map-drawing__line" });
  };
  for (const p of sorted) {
    const key = `pipeline:${text(p.recipe_id)}`;
    for (const f of sourcesOf(p)) join(`source:${f.key}`, key);
    const t = typesOf(p);
    for (const type of [...new Set(t.items.map((i) => i.type))]) join(key, `type:${type}`);
    for (const l of t.links) join(key, `link:${l}`);
  }
  // A box chosen (slice 4): it is marked; what a line joins to it stays; every other box and line is faded. Nothing else changes.
  const chosen = at.chosen ?? null;
  if (chosen !== null && byKey.has(chosen)) {
    const near = new Set<string>([chosen]);
    for (const l of lines) if (l.from === chosen || l.to === chosen) near.add(l.from).add(l.to);
    for (const b of boxes) b.classes += b.key === chosen ? " dataset-map-drawing__box--chosen" : near.has(b.key) ? "" : " dataset-map-drawing__box--faded";
    // Draft v9.1: the chosen box's own lines turn blue, the rest fade.
    for (const l of lines) l.classes += l.from !== chosen && l.to !== chosen ? " dataset-map-drawing__line--faded" : " dataset-map-drawing__line--lit";
  }
  const modelTypes = at.model ? [...new Set([...at.model.items.map((i) => i.type), ...at.model.links])] : [];
  const columnOrder = [...types.map(([t]) => t), ...links];

  // ---- Draft v9.1 (hand-off 080, D-263): the columns as v9.1 draws them, from the boxes above.
  const V = DRAWING_WORDS.v91;
  const feeds = (key: string): number => lines.filter((l) => l.from === key).length;
  // A source's name is its registered name, or its file; never clipped (the box wraps); under it, how many pipelines it feeds.
  const sourceBoxes = grouped.map((f) => byKey.get(`source:${f.key}`) as MapBox);
  for (const [i, f] of grouped.entries()) {
    const box = sourceBoxes[i] as MapBox;
    const name = f.file === null ? undefined : at.registered?.get(f.file);
    Object.assign(box, { name: name ?? baseName(fileWords(f)), small: V.feeds(feeds(box.key)), kindWords: V.source });
  }
  const groupSources = at.groupSources !== false && kinds !== null;
  const sourcesColumn: MapColumn = {
    count: files.length,
    grouped: groupSources,
    groups: groupSources
      ? order
          .map((g) => {
            const here = grouped.filter((f) => sourceGroup(f) === g);
            const csv = here.every((f) => f.file !== null && /\.csv$/i.test(f.file));
            return { key: g, name: g === "files" ? (csv ? V.sourceGroups.filesCsv : V.sourceGroups.files) : V.sourceGroups[g], all: here.map((f) => byKey.get(`source:${f.key}`) as MapBox) };
          })
          .filter((g) => g.all.length > 0)
          .map((g) => ({ key: g.key, name: g.name, count: g.all.length, boxes: g.all.slice(0, GROUP_SHOWN), more: Math.max(0, g.all.length - GROUP_SHOWN) }))
      : [{ key: "all", name: "", count: sourceBoxes.length, boxes: sourceBoxes, more: 0 }],
  };
  // The domain model by kind: people and groups, places, objects, events, any other class by its own name, then the links.
  const typeBoxes = types.map(([type, pole]) => {
    const box = byKey.get(`type:${type}`) as MapBox;
    const word = pole.toLowerCase() === "event" ? V.event : V.item;
    return Object.assign(box, { name: type, small: at.model ? `${word} · ${status(type)}` : word, kindWords: V.type_ });
  });
  const linkBoxes = links.map((l) => Object.assign(byKey.get(`link:${l}`) as MapBox, { name: l, small: at.model ? `${V.link} · ${status(l)}` : V.link, kindWords: V.type_ }));
  const kindOf = (pole: string): { key: string; name: string; rank: number } => {
    const p = pole.toLowerCase();
    if (["person", "people", "organisation", "organization", "group"].includes(p)) return { key: "people", name: V.modelGroups.people, rank: 0 };
    if (["location", "place", "site"].includes(p)) return { key: "places", name: V.modelGroups.places, rank: 1 };
    if (["object", "asset", "device", "vehicle", "document", "item"].includes(p)) return { key: "objects", name: V.modelGroups.objects, rank: 2 };
    if (p === "event") return { key: "events", name: V.modelGroups.events, rank: 3 };
    return { key: `class-${p}`, name: kindWords(pole), rank: 4 };
  };
  const groupModel = at.groupModel !== false;
  const modelGroups: { key: string; name: string; rank: number; all: MapBox[] }[] = [];
  for (const [i, [, pole]] of types.entries()) {
    const kind = kindOf(pole);
    const found = modelGroups.find((g) => g.key === kind.key) ?? modelGroups[modelGroups.push({ ...kind, all: [] }) - 1];
    (found as { all: MapBox[] }).all.push(typeBoxes[i] as MapBox);
  }
  modelGroups.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  for (const g of modelGroups) g.all.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  if (linkBoxes.length > 0) modelGroups.push({ key: "links", name: V.modelGroups.links, rank: 5, all: linkBoxes });
  const modelColumn: MapColumn = {
    count: typeBoxes.length + linkBoxes.length,
    grouped: groupModel,
    groups: groupModel
      ? modelGroups.map((g) => ({ key: g.key, name: g.name, count: g.all.length, boxes: g.all.slice(0, GROUP_SHOWN), more: Math.max(0, g.all.length - GROUP_SHOWN) }))
      : [{ key: "all", name: "", count: typeBoxes.length + linkBoxes.length, boxes: [...typeBoxes, ...linkBoxes], more: 0 }],
  };
  // The pipelines: the run order's stages (`runStages`, the one place they are worked out), each pipeline once, numbered.
  const pipeBox = (p: DrawnPipeline): MapBox => byKey.get(`pipeline:${text(p.recipe_id)}`) as MapBox;
  for (const p of sorted) {
    const { items: its, links: lks } = typesOf(p);
    const writes = [...new Set([...its.map((i) => i.type), ...lks])];
    const w = writes.length === 0 ? V.writesNothing : V.writes(writes.join(", "));
    const draft = !DEPLOYED.has(text(p.status));
    const short = lastRunShort(p, at.runs ?? null);
    const said = draft ? `${V.draftNotRun} · ${w}` : short === null ? w : `${w} · ${short === DRAWING_WORDS.notRun ? V.notRunYet : short}`;
    const flagged = text(p.status) === "flagged" ? `${STATUS_WORDS["flagged"]} · ` : "";
    const box = pipeBox(p);
    Object.assign(box, { name: nameOf(p), small: `${flagged}${said}`, kindWords: V.pipeline, order: null });
    if (draft) box.classes += " dataset-map-drawing__box--draft";
  }
  const stages =
    at.order === null
      ? null
      : runStages(
          sorted.map((p) => ({ id: text(p.recipe_id), name: nameOf(p) })),
          at.order ?? new Map(),
        ).map((s): MapStage => {
          const all = s.pipelines.map((q) => {
            const box = byKey.get(`pipeline:${q.id}`) as MapBox;
            box.order = q.order;
            return box;
          });
          return { number: s.number, waits: s.number === 1 ? V.runsFirst : V.waitsFor(s.number - 1), boxes: all, more: 0 };
        });
  const addBox = byKey.get("add:pipeline") ?? null;
  if (addBox !== null) Object.assign(addBox, { name: DRAWING_WORDS.addPipeline, small: "", kindWords: "" });
  const pipelinesColumn = { count: sorted.length, stages, plain: stages === null ? sorted.map(pipeBox) : [], add: addBox };
  // Lines run between the boxes drawn: a box past its group's or stage's first rows is in the tables, not on the map.
  const drawnKeys = new Set([...sourcesColumn.groups, ...modelColumn.groups].flatMap((g) => g.boxes.map((b) => b.key)));
  for (const b of stages === null ? pipelinesColumn.plain : stages.flatMap((s) => s.boxes)) drawnKeys.add(b.key);
  const drawnLines = lines.filter((l) => drawnKeys.has(l.from) && drawnKeys.has(l.to));
  return {
    sourcesColumn,
    modelColumn,
    pipelinesColumn,
    ...(at.model ? { count: typesMapped(sorted, at.model) } : {}),
    notMapped: columnOrder.filter((t) => modelTypes.includes(t) && !written.has(t)),
    addHref,
    width: PAD * 2 + 3 * COL_W - (COL_W - BOX_W),
    // As high as its longest column (the frame fits it: hand-off 071 item 4 (a)); never less than one row.
    height: Math.max(TOP + BOX_H, ...cursor.map((y) => y - (ROW_H - BOX_H))) + PAD,
    headings: DRAWING_WORDS.columns.map((t, i) => ({ x: PAD + i * COL_W + BOX_W / 2, text: t })),
    boxes,
    lines: drawnLines,
    groups,
  };
}

/** What the run order shows (prototype v9.2's "Show" switch, hand-off 097 point 2): every pipeline, those that need you, or the deployed. */
export type RunShow = "all" | "needs" | "deployed";

/** One row of the run order table (hand-off 080 item 4; v9.2, hand-off 097 point 2). */
export interface RunRow {
  order: number;
  id: string;
  key: string;
  /** The tail of the row's HTML id (`dataset-map-row-<slug>`), which a Needs you link lands on. */
  slug: string;
  name: string;
  href: string;
  /** v9.2's line under the name: "writes Location, Establishment · after: nothing". */
  writes: string;
  lastRun: string;
  state: { text: string; kind: "good" | "warning" | "neutral" | "bad" };
  /** A draft, a pipeline never run, one whose last run failed, or one that needs attention: in the Needs you box and its Show choice. */
  needs: boolean;
  chosen: boolean;
  /** Past its stage's first rows ("and N more deployed in stage S · Show all N"): hidden until Show all, or a filter that matches it. */
  past: boolean;
  /** Hidden by the Show choice or the words in Find a pipeline that the address asked for. */
  hidden: boolean;
  /** Its name as Find a pipeline matches it (the module's live filter reads it). */
  find: string;
}
export interface RunStage {
  number: number;
  /** "Stage 1", and its line: "— runs first — 2 pipelines, all deployed". */
  head: string;
  line: string;
  /** Open, or folded to its row (a stage with nothing needing you starts folded). */
  open: boolean;
  /** The map with this stage's fold turned, for scripts off (the module makes the fold a button). */
  foldHref: string;
  rows: RunRow[];
  more: number;
  count: number;
}
/** One line of the Needs you box: the pipeline's number and name (a link that opens its row and picks it on the map), and why. */
export interface NeedsLine {
  order: number;
  name: string;
  href: string;
  reason: string;
}
export interface RunTable {
  stages: RunStage[];
  total: number;
  showAllHref: string;
  counts: { all: number; needs: number; deployed: number };
  needs: NeedsLine[];
  /** A Show choice other than All, or words in Find a pipeline: the rows that match are shown, in their stages opened. */
  filtered: boolean;
  /** "Fold every stage" with scripts off: the address with every stage folded, or (when none is open) every stage opened. */
  everyHref: string;
  anyOpen: boolean;
}

/** "20 Dec 01:17": a run's start as the run order table says it, in UTC (the run's own clock), or `null` for a time that is not one. */
function whenOf(value: unknown): string | null {
  const at = typeof value === "string" ? new Date(value) : null;
  if (at === null || Number.isNaN(at.getTime())) return null;
  const day = at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return `${day} ${time}`;
}

const FAILED = new Set(["failed", "refused", "blocked"]);

/**
 * The run order table under the map (hand-off 080 item 4, to prototype v9.2 by hand-off 097 point 2): a `<tbody>` a stage, from `runStages`
 * (the same stages as the map's middle column), each pipeline once with its number, "writes … · after: …" under its name, its state and its
 * last run; the Needs you lines and the Show counts. Everything comes from what the page already reads: the pipelines the Conduit gave the
 * person, the stored order and the deployed pipelines' runs (a draft is never run; runs not read are never said as never run). Long stages
 * show their first rows unless `all`; a row that needs you or is chosen is never cut. `null` where the stored order could not be read.
 */
export function runOrderTableOf(
  pipelines: readonly DrawnPipeline[],
  at: {
    order: ReadonlyMap<string, readonly string[]> | null;
    runs: Record<string, { status: number; list: unknown[] | undefined }> | null;
    here: string;
    all: boolean;
    near: ReadonlySet<string>;
    /** v9.2: the box chosen (its stage opens), the Show choice and Find's words, and the stages the address opened (`null`: as they start). */
    chosen?: string | null;
    show?: RunShow;
    find?: string;
    stages?: ReadonlySet<number> | null;
    /** The address with these stages open, landing on `anchor`; and a Needs you line's address for a pipeline. */
    stagesHref?: (open: readonly number[] | "none", anchor: string) => string;
    needsHref?: (id: string, slug: string) => string;
  },
): RunTable | null {
  if (at.order === null || pipelines.length === 0) return null;
  const V = DRAWING_WORDS.v91;
  const W = DRAWING_WORDS.v92;
  const show = at.show ?? "all";
  const find = (at.find ?? "").trim().toLowerCase();
  const filtered = show !== "all" || find !== "";
  const stagesHref = at.stagesHref ?? ((open, anchor) => `${at.here}&stages=${open === "none" ? "none" : open.join(",")}#${anchor}`);
  const slugOf = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, "-");
  const needsHref = at.needsHref ?? ((id, slug) => `${at.here}&chosen=pipeline:${encodeURIComponent(id)}#dataset-map-row-${slug}`);
  const byId = new Map(pipelines.map((p) => [text(p.recipe_id), p]));
  const stages = runStages(
    pipelines.map((p) => ({ id: text(p.recipe_id), name: nameOf(p) })),
    at.order,
  );
  // What runs after each pipeline (of those the person sees): a draft nothing waits for says so.
  const waitedOn = new Set(stages.flatMap((s) => s.pipelines.flatMap((q) => q.waitsFor)));
  const needs: NeedsLine[] = [];
  const row = (q: { id: string; order: number; waitsFor: string[] }, stage: number): RunRow => {
    const p = byId.get(q.id) as DrawnPipeline;
    const deployed = DEPLOYED.has(text(p.status));
    const read = at.runs?.[q.id];
    const last = read?.list?.[0];
    const lastWhen = isObject(last) ? whenOf(last["started_at"]) : null;
    const lastRun = !deployed ? V.never : read === undefined || read.list === undefined ? V.runsUnread : isObject(last) ? (lastWhen ?? V.never) : V.never;
    const { items, links } = typesOf(p);
    const itemTypes = [...new Set(items.map((i) => i.type))];
    let state: RunRow["state"];
    let reason: string | null = null;
    if (!deployed) {
      state = { text: V.states.draft, kind: "warning" };
      reason = waitedOn.has(q.id) ? W.draftNever : `${W.draftNever} ${W.nothingWaits(stage)}`;
    } else if (text(p.status) === "flagged") {
      state = { text: V.states.attention, kind: "bad" };
      reason = W.attention;
    } else if (read?.list !== undefined && read.list.length === 0) {
      state = { text: V.states.notRun, kind: "neutral" };
      const what =
        itemTypes.length > 0 && links.length > 0
          ? W.itemsAndLinks(itemTypes.join(", "), links.join(", "))
          : itemTypes.length > 0
            ? W.items(itemTypes.join(", "))
            : links.length > 0
              ? W.links(links.join(", "))
              : null;
      reason = what === null ? W.notRunYet : W.notRunWithout(stage, what);
    } else if (isObject(last) && FAILED.has(text(last["outcome"]))) {
      state = { text: W.failedState, kind: "bad" };
      reason = lastWhen === null ? W.failed : W.failedOn(lastWhen);
    } else state = { text: V.states.deployed, kind: "good" };
    const waits = q.waitsFor.map((id) => nameOf(byId.get(id) as DrawnPipeline)).sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true, sensitivity: "base" }));
    const types = [...new Set([...itemTypes, ...links])];
    const slug = slugOf(q.id);
    if (reason !== null) needs.push({ order: q.order, name: nameOf(p), href: needsHref(q.id, slug), reason });
    const name = nameOf(p);
    const matches = (show === "all" || (show === "needs") === (reason !== null)) && (find === "" || name.toLowerCase().includes(find));
    return {
      order: q.order,
      id: q.id,
      key: `pipeline:${q.id}`,
      slug,
      name,
      href: `${at.here}&chosen=pipeline:${encodeURIComponent(q.id)}#detail`,
      writes: W.writesAfter(types.length === 0 ? V.writesNothing : V.writes(types.join(", ")), waits.length === 0 ? V.nothing : waits.join(", ")),
      lastRun,
      state,
      needs: reason !== null,
      chosen: at.near.has(`pipeline:${q.id}`),
      past: false,
      hidden: filtered && !matches,
      find: name.toLowerCase(),
    };
  };
  const drawn = stages.map((s) => {
    const rows = s.pipelines.map((q) => row(q, s.number));
    // Long stages show their first rows; one that needs you, or the one chosen, is never cut (its Needs you link opens it).
    let shown = 0;
    for (const r of rows) {
      if (at.all || r.needs || r.key === at.chosen || shown < STAGE_SHOWN) shown += 1;
      else r.past = true;
    }
    const startsOpen = rows.some((r) => r.needs || r.key === at.chosen) || (filtered && rows.some((r) => !r.hidden));
    const open = at.stages === null || at.stages === undefined ? startsOpen : at.stages.has(s.number);
    const counts = [
      [rows.filter((r) => r.state.text === V.states.draft).length, W.drafts],
      [rows.filter((r) => r.state.text === V.states.notRun).length, W.notRun],
      [rows.filter((r) => r.state.text === W.failedState).length, W.failedCount],
      [rows.filter((r) => r.state.text === V.states.attention).length, W.attentionCount],
    ] as const;
    const said = counts.filter(([n]) => n > 0).map(([n, words]) => words(n));
    const summary = `${W.pipelines(rows.length)}, ${said.length === 0 ? W.allDeployed : said.join(", ")}`;
    return { number: s.number, head: W.stage(s.number), line: `— ${s.number === 1 ? W.runsFirst : W.after(s.number - 1)} — ${summary}`, open, rows, more: filtered ? 0 : rows.filter((r) => r.past).length, count: rows.length };
  });
  const openNow = drawn.filter((s) => s.open).map((s) => s.number);
  const anyOpen = openNow.length > 0;
  const total = pipelines.length;
  return {
    total,
    showAllHref: `${at.here}&run=all#dataset-map-run`,
    stages: drawn.map((s) => {
      const turned = s.open ? openNow.filter((n) => n !== s.number) : [...openNow, s.number].sort((a, b) => a - b);
      return { ...s, foldHref: stagesHref(turned.length === 0 ? "none" : turned, `dataset-map-stage-${s.number}`) };
    }),
    counts: { all: total, needs: needs.length, deployed: total - needs.length },
    needs,
    filtered,
    everyHref: stagesHref(anyOpen ? "none" : drawn.map((s) => s.number), "dataset-map-run"),
    anyOpen,
  };
}
