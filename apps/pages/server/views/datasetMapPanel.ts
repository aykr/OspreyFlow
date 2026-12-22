/**
 * The dataset map's detail panel (slice DM2; ADR-140 Amendment 23 point 8; Amendment 22 item 7; `spec/09_INGEST_STUDIO.md` §1.2;
 * Scenario DM, rows DM39 to DM49). Pure: what the map read, and the box chosen (`&chosen=<kind>:<id>`), in; the panel's facts, its
 * links out and, for a pipeline, its actions, out. Nothing here is a call: the panel reads nothing the map did not.
 *
 *  - **a pipeline:** its status, version and stages in the Studio's words, what it reads and writes, what it runs after (only when
 *    an order is stored, as the table's column), and its last run (the Studio frame's own runs read); *Open in the editor*; and its
 *    actions, Test, Deploy as v{n} and Deploy and run now (the scenario's Load now), each offered by its right (IS4e's
 *    `actionsView`), none for a pipeline that writes nothing. The map acts on the saved pipeline, and says so;
 *  - **a source:** the pipelines that read it; *Open the source* for a reader who may read the dataset's sources (O13 (a));
 *  - **a type:** its class, the pipelines that write it; *Open the domain model*.
 *
 * A box the map does not draw, whether it holds none or holds one hidden from the person, is the same one notice and no panel.
 */
import { actionsView } from "../pipelineActions.js";
import type { ActionOutcome, ActionsView } from "../pipelineActions.js";
import { TARGET_WORDS } from "../pipelineTargets.js";
import type { DrawnPipeline, MapDrawing, MapTableRow } from "./datasetMapDrawing.js";
import { DRAWING_WORDS, mapTableOf } from "./datasetMapDrawing.js";
import type { MapRow } from "./datasetMapWords.js";

export const PANEL_WORDS = {
  // The chosen pipeline's tabs (batch 1, slice 5; the design's §5.3). Database commands waits for ruling R6's amendment.
  tabsTitle: "This pipeline",
  rowTemplate: "Row template",
  checks: "Checks",
  definition: "Definition",
  rowItem: (type: string, ref: string, how: string) => `${type} “${ref}”: ${how}`,
  newEach: "a new record for every row",
  foundBy: (field: string) => `the record already held, found by ${field}`,
  rowLink: (type: string, from: string, to: string) => `${type}: from “${from}” to “${to}”`,
  writesNothingYet: "It writes nothing yet: add an item in the editor.",
  checksSay: "The checks on load are the case's rules that judge each row as this pipeline loads it, and what a hit does.",
  checksLink: "Open its load rules",
  definitionSay: "The definition is the pipeline's steps and their settings, as the Studio keeps them.",
  definitionLink: "Open its definition",
  // The database commands tab (ADR-003 Amendment 2; rulings R6 and R22): folded away, read-only, for holders of its right.
  commands: "Database commands",
  commandsHidden: "Hidden by default. For debugging: the Studio writes these commands, and they are never edited here.",
  commandsShow: "Show database commands",
  commandsHide: "Hide database commands",
  commandsLanguage: (language: string) => `As the store is sent them: ${language}. Every value is a named parameter, never a row's value.`,
  commandsNotDescribed: "This store does not describe its commands.",
  commandsUnread: "The database commands could not be read just now. Try again in a few minutes.",
  heading: "Detail",
  // Draft v9.1's word for leaving the chosen item (its script's `pick`; hand-off 088 item 4): back to the empty Detail.
  clear: "Clear",
  notOnMap: "That is not on this dataset's map.",
  saved: "Uses the saved pipeline: unsaved changes in the editor are not tested or deployed.",
  openEditor: "Open in the pipeline editor",
  openPage: "Open the pipeline's page",
  reopenNote: "A deployed pipeline is changed in a new draft: open its page and choose Reopen for editing.",
  openSource: "Open the source",
  openModel: "Open the domain model",
  status: "Status",
  version: "Version",
  stages: "Stages",
  reads: "Reads",
  writes: "Writes",
  runsAfter: "Runs after",
  lastRun: "Last run",
  file: "File",
  readBy: "Read by",
  writtenBy: "Written by",
  class: "Class",
  kind: "Kind",
  item: "An item of the domain model",
  link: "A link of the domain model",
  notRunYet: "Not run yet",
  notDeployed: "Not deployed, so not run",
  runsUnread: "Not shown to you",
  lastRunWas: (outcome: string, at: string) => `${outcome}, ${at}`,
  nothing: "Nothing",
} as const;

export interface PanelView {
  kind: "pipeline" | "source" | "type" | "link";
  key: string;
  heading: string;
  /** A pipeline's note, the rest of its label after its name (hand-off 072 item 3, D-255): said under the heading; null for none. */
  note?: string | null;
  facts: { key: string; value: string }[];
  /** The box's own place on the map, which Close goes back to. */
  closeHref: string;
  /** For a pipeline: its identifier, the editor's address, and its actions; for a source, whether its page may be linked. */
  pipelineId: string | null;
  editorHref: string | null;
  /** A pipeline that is not a draft: its own page, where Reopen for editing makes the draft (hand-off 074); null for a draft. */
  pageHref?: string | null;
  actions: ActionsView | null;
  mayOpenSource: boolean;
  outcome: ActionOutcome | null;
  /** For a source: Add a pipeline from this source (slice 3), a new pipeline's Connect form with its file chosen; null when not offered. */
  fromSourceHref?: string | null;
  /** 0.7.6 item 8.20p: Add a pipeline from this source as one action (8.20's route), for a holder of `edit_pipelines` and a profiled
   * source whose registered id is known; the Connect link above stays for any other source or reader (Connect profiles it on the way). */
  addPipeline?: { source: string } | null;
  /** For a source: its own settings page, where the registered source's id is known (hand-off 074); else the Sources place is linked. */
  sourceHref?: string | null;
  /** For a pipeline, its tabs (slice 5): its row template in words, and where its checks and its definition are. */
  tabs?: { items: string[]; links: string[]; loadRulesHref: string; definitionHref: string };
  /**
   * The database commands tab (ADR-003 Amendment 2), for a holder of `read_store_commands` alone: closed, with the link that opens it;
   * or open, with what the Conduit answered (the commands, a store that cannot describe them, or why they were not read).
   */
  commands?: { showHref: string; hideHref: string; open: false } | { showHref: string; hideHref: string; open: true; language: string | null; text: string | null; said: string | null };
}

/** A row template's items and links, in words (slice 5), from what the registry gave the map: no read of its own (DM39). */
function templateWords(template: Record<string, unknown>): { items: string[]; links: string[] } {
  const items = (Array.isArray(template["entities"]) ? template["entities"] : []).filter(isObject).map((e) => {
    const how = text(e["on_match"]) === "reference" && text(e["match_on"]) !== "" ? PANEL_WORDS.foundBy(text(e["match_on"])) : PANEL_WORDS.newEach;
    return PANEL_WORDS.rowItem(text(e["type"]), text(e["ref"]), how);
  });
  const links = (Array.isArray(template["edges"]) ? template["edges"] : []).filter(isObject).map((l) => PANEL_WORDS.rowLink(text(l["type"]), text(l["from"]), text(l["to"])));
  return { items, links };
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const joined = (items: readonly string[]): string => (items.length === 0 ? PANEL_WORDS.nothing : items.join(", "));
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The box's key as the tail of the HTML id its box carries on the map (`box-<slug>`). */
export const boxSlug = (key: string): string => key.replace(/[^A-Za-z0-9_-]/g, "-");

/**
 * The panel for the chosen box, `"notOnMap"` for a box the drawing does not hold (or holds hidden from this person: the same), or
 * `null` when none is chosen.
 */
export function panelOf(
  chosen: string | null,
  at: { addHref?: string | null;
    pipelines: readonly DrawnPipeline[];
    drawing: MapDrawing | "tooLarge" | null;
    rows: readonly MapRow[];
    drawsOrder: boolean;
    runs: Record<string, { status: number; list: unknown[] | undefined }> | null;
    rights: ReadonlySet<string> | null;
    datasetId: string;
    here: string;
    /** Each registered source's id by its file, for a reader of the dataset's sources; else null. */
    sourceIds?: ReadonlyMap<string, string> | null;
    /** 0.7.6 item 8.20p: the profiled sources' files, for a reader of the dataset's sources; else null. */
    profiled?: ReadonlySet<string> | null;
  },
): PanelView | "notOnMap" | null {
  if (chosen === null) return null;
  const drawn = at.drawing !== null && at.drawing !== "tooLarge" ? at.drawing.boxes.find((b) => b.key === chosen) : undefined;
  if (drawn === undefined) return "notOnMap";
  const kind = chosen.slice(0, chosen.indexOf(":"));
  const id = chosen.slice(chosen.indexOf(":") + 1);
  const table = mapTableOf(at.pipelines, at.runs);
  const rowOf = (p: DrawnPipeline): MapTableRow | undefined => table.find((r) => r.id === text(p.recipe_id));
  const base = { key: chosen, closeHref: `${at.here}#box-${boxSlug(chosen)}`, pipelineId: null, editorHref: null, actions: null, mayOpenSource: false, outcome: null };
  const names = (pick: (p: DrawnPipeline) => boolean): string[] => at.pipelines.filter(pick).map((p) => rowOf(p)?.name ?? "Unnamed").sort((a, b) => a.localeCompare(b, "en-GB"));
  if (kind === "pipeline") {
    const p = at.pipelines.find((x) => text(x.recipe_id) === id);
    const row = at.rows.find((r) => r.id === id);
    if (p === undefined || row === undefined) return "notOnMap";
    const t = rowOf(p);
    const runs = at.runs?.[id];
    const lastRun = !row.deployed
      ? PANEL_WORDS.notDeployed
      : runs === undefined || runs.list === undefined
        ? PANEL_WORDS.runsUnread
        : runs.list.length === 0
          ? PANEL_WORDS.notRunYet
          : ((r) => (isObject(r) ? PANEL_WORDS.lastRunWas(text(r["outcome"]), text(r["started_at"])) : PANEL_WORDS.runsUnread))(runs.list[0]);
    const template = isObject(p.row_template) ? p.row_template : {};
    const writesSomething = (Array.isArray(template["entities"]) && template["entities"].length > 0) || (Array.isArray(template["edges"]) && template["edges"].length > 0);
    const version = Number(row.version.replace(/^v/, ""));
    const mayEdit = at.rights === null || at.rights.has("edit_pipelines");
    return {
      ...base,
      kind: "pipeline",
      heading: t?.name ?? row.name,
      note: t?.note ?? null,
      facts: [
        { key: PANEL_WORDS.status, value: row.status },
        { key: PANEL_WORDS.version, value: row.version },
        { key: PANEL_WORDS.stages, value: row.stages },
        { key: PANEL_WORDS.reads, value: joined(t?.reads ?? []) },
        { key: PANEL_WORDS.writes, value: joined(t?.writes ?? []) },
        ...(at.drawsOrder ? [{ key: PANEL_WORDS.runsAfter, value: row.runsAfter }] : []),
        { key: PANEL_WORDS.lastRun, value: lastRun },
      ],
      pipelineId: id,
      // The editor, canvas on, for a draft the person may edit (hand-off 074); a deployed pipeline's own page otherwise, where Reopen for editing is.
      editorHref: text(p.status) === "draft" && mayEdit ? `/studio/pipelines?${new URLSearchParams({ dataset: at.datasetId, pipeline: id, view: "edit", mode: "expert" }).toString()}#editor` : null,
      pageHref: text(p.status) === "draft" ? null : `/studio/pipelines?${new URLSearchParams({ dataset: at.datasetId, pipeline: id }).toString()}`,
      actions: actionsView([...(at.rights ?? [])], Number.isInteger(version) ? version : 0, { changes: 0, writesNothing: writesSomething ? null : TARGET_WORDS.writesNothing }),
      tabs: {
        ...templateWords(template),
        loadRulesHref: `/studio/load-rules?${new URLSearchParams({ dataset: at.datasetId, pipeline: id }).toString()}`,
        definitionHref: `/studio/pipelines?${new URLSearchParams({ dataset: at.datasetId, pipeline: id, view: "definition" }).toString()}`,
      },
    };
  }
  if (kind === "source") {
    return {
      ...base,
      kind: "source",
      heading: drawn.title.slice(drawn.title.indexOf(": ") + 2),
      // UX07: the file by its name (`shownFile`), never the server's path; the registry's own value (`sourceFile`) is only looked up.
      facts: [{ key: PANEL_WORDS.file, value: drawn.shownFile ?? DRAWING_WORDS.notRecorded }, { key: PANEL_WORDS.readBy, value: joined(names((p) => rowOf(p)?.readKeys.includes(id) === true)) }],
      mayOpenSource: at.rights?.has("add_ingest_files") === true,
      sourceHref: drawn.sourceFile === undefined || at.sourceIds?.get(drawn.sourceFile) === undefined ? null : `/studio/sources?${new URLSearchParams({ dataset: at.datasetId, view: "settings", source: at.sourceIds.get(drawn.sourceFile) as string }).toString()}`,
      // A file a pipeline can be started from: a recorded one with no folder in it, for a holder of Edit pipelines (slice 3).
      fromSourceHref: at.addHref && drawn.sourceFile !== undefined && !drawn.sourceFile.includes("/") ? `${at.addHref}&${new URLSearchParams({ source: drawn.sourceFile }).toString()}` : null,
      addPipeline:
        at.rights?.has("edit_pipelines") === true && drawn.sourceFile !== undefined && at.sourceIds?.get(drawn.sourceFile) !== undefined && at.profiled?.has(drawn.sourceFile) === true
          ? { source: at.sourceIds.get(drawn.sourceFile) as string }
          : null,
    };
  }
  const writes = (p: DrawnPipeline): boolean => rowOf(p)?.writes.includes(id) === true;
  return {
    ...base,
    kind: kind === "link" ? "link" : "type",
    heading: id,
    facts: [
      kind === "link" ? { key: PANEL_WORDS.kind, value: PANEL_WORDS.link } : { key: PANEL_WORDS.class, value: classWords(drawn.klass ?? drawn.lines[0]) },
      { key: PANEL_WORDS.writtenBy, value: joined(names(writes)) },
    ],
  };
}

/** A class as the panel says it: its word with a capital (the ontology keeps `event`; a row template may say `Event`). */
function classWords(klass: string): string {
  return klass.charAt(0).toUpperCase() + klass.slice(1);
}
