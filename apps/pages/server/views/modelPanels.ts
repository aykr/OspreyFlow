/**
 * The Model step's three panels (batch 1, slice 15; the design of 16 November, §5.1 and M1): the starting point, the entity and
 * link types under the class each sits in, and the reference lists. Plain logic from what the Conduit answered to what the page
 * draws; nothing here is a page or a call.
 *
 * The types are the deployment's ontology (`GET /v1/ontology`) narrowed to the core and the model's own packs (`type_packs` names
 * the pack of each type a pack adds; a type it does not name is the core's), with the model's own entity and link types added. A
 * type the draft adds that the live version does not hold is "new in draft", said in words (the design's §7: never by colour alone).
 */
import { PACKS } from "./studioWords.js";
import type { Extension } from "./modelWords.js";
import type { DiagramInput } from "./modelDiagram.js";

export const PANEL_WORDS = {
  startHeading: "Starting point",
  core: "The core model, always on",
  builtOn: "Built on:",
  coreShort: "Core, always on",
  packsLegend: "Packs",
  packsHint: "Packs add types. They never remove or rename a core type.",
  pinned: (version: number) => `Pinned at version ${version}`,
  carried: (version: number) => `Version ${version}, as this deployment carries it`,
  notCarried: "This deployment does not carry it",
  packLine: (label: string, version: number) => `${label}, version ${version}`,
  saveStart: "Save the starting point",
  notCarriedProblem: (label: string) => `This deployment does not carry the ${label} pack, so it cannot be added to the starting point.`,
  ontologyUnread: "The deployment's packs could not be read, so the starting point was not saved. Nothing was changed. Try again in a few minutes.",
  typesHeading: "Entity types",
  typesUnread: "The types could not be read. Try again in a few minutes.",
  linksHeading: "Link types",
  noLinks: "No link types.",
  linkFrom: "From",
  linkTo: "To",
  linkNoEnds: "No ends declared",
  linkColumns: ["Link type", "From", "To"] as readonly string[],
  changesLine: (names: readonly string[]): string => `Your draft changes the model: ${names.join(", ")}.`,
  inspect: "Inspect the changes in the diagram",
  changesLabel: "What your draft changes",
  noChanges: "No draft is open, or it changes nothing yet.",
  newInDraft: "new in draft",
  listsHeading: "Reference lists",
  noLists: "This model has no reference lists yet.",
  listsLink: "Reference lists, and adding one from a file",
  actionsLabel: "What to do with the model",
  impact: "See the impact and make it live",
  versions: "Versions, newest first",
} as const;

/** The five classes, in the design's order, with their words. */
export const CLASSES: readonly { value: string; label: string }[] = [
  { value: "person", label: "Person" },
  { value: "object", label: "Object" },
  { value: "location", label: "Location" },
  { value: "event", label: "Event" },
  { value: "organisation", label: "Organisation" },
];

/** What the panels read of `GET /v1/ontology`. */
export interface OntologyRead {
  entities: { name: string; pole: string }[];
  links: { name: string; from: string[]; to: string[] }[];
  packs: Record<string, number>;
  typePacks: Record<string, string>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

/** The ontology's answer as the panels read it, or null when it is not one. */
export function ontologyRead(json: unknown): OntologyRead | null {
  if (!isObject(json) || !Array.isArray(json["entity_types"]) || !Array.isArray(json["edge_types"])) return null;
  const entities = (json["entity_types"] as unknown[]).filter(isObject).map((t) => ({ name: text(t["name"]), pole: text(t["pole_class"]) })).filter((t) => t.name !== "");
  const links = (json["edge_types"] as unknown[])
    .filter(isObject)
    .filter((t) => t["system"] !== true && t["hidden"] !== true && t["basis"] !== "probabilistic")
    .map((t) => ({ name: text(t["name"]), from: texts(t["from"]), to: texts(t["to"]) }))
    .filter((t) => t.name !== "");
  const packs = isObject(json["packs"]) ? Object.fromEntries(Object.entries(json["packs"]).filter((e): e is [string, number] => typeof e[1] === "number")) : {};
  const typePacks = isObject(json["type_packs"]) ? Object.fromEntries(Object.entries(json["type_packs"]).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
  return { entities, links, packs, typePacks };
}

/** The model the panels draw: its packs, its own extensions, its lists, and whether it is the draft. */
export interface PanelModel {
  packs: Record<string, number>;
  extensions: readonly Extension[];
  reference_lists: readonly string[];
}

export interface Panels {
  packs: { name: string; label: string; on: boolean; hint: string; line: string | null }[];
  /** Each class's types in words (`types`), and the same as rows naming each and whether the draft adds it (`fresh`: Remove is for those, hand-off 079). */
  classes: { label: string; types: string[]; rows: { name: string; text: string; fresh: boolean; removable: boolean }[] }[] | null;
  links: string[] | null;
  /** Each link type with the entity types it runs from and to (the core's from the ontology, the model's own from its extension). */
  linkRows: { name: string; from: string; to: string; fresh: boolean; removable: boolean }[] | null;
  lists: string[];
  /** The picture's types and links, from the same reads: `null` when the ontology was not read. */
  diagram: DiagramInput | null;
  /** What the draft adds to the live version, by name: entity types, then link types; empty with no draft. */
  changes: string[];
}

const byName = (a: string, b: string): number => a.localeCompare(b, "en-GB");

/** The three panels for `model` (the draft, or the live version when there is none); `live` says what is not new. */
export function panelsOf(model: PanelModel, live: PanelModel | null, isDraft: boolean, ontology: OntologyRead | null): Panels {
  const held = new Set((live?.extensions ?? []).map((e) => e.name));
  const fresh = (name: string): string => (isDraft && !held.has(name) ? `${name} (${PANEL_WORDS.newInDraft})` : name);
  const inModel = (name: string): boolean => {
    const pack = ontology?.typePacks[name];
    return pack === undefined || model.packs[pack] !== undefined;
  };
  const own = model.extensions.filter((e) => e.retired_in === null || e.retired_in === undefined);
  const packs = PACKS.map((p) => {
    const pin = model.packs[p.name];
    const carried = ontology?.packs[p.name];
    const hint = pin !== undefined ? PANEL_WORDS.pinned(pin) : carried !== undefined ? PANEL_WORDS.carried(carried) : PANEL_WORDS.notCarried;
    return { name: p.name, label: p.label, on: pin !== undefined, hint, line: pin === undefined ? null : PANEL_WORDS.packLine(p.label, pin) };
  });
  const classes =
    ontology === null
      ? null
      : CLASSES.map((c) => {
          const names = new Set<string>();
          for (const t of ontology.entities) if (t.pole === c.value && inModel(t.name)) names.add(t.name);
          const ownNames = own.filter((e) => e.kind === "entity_type" && e.pole_class === c.value).map((e) => e.name);
          const sorted = [...new Set([...names, ...ownNames])].sort(byName);
          // 080: every type of the draft's own in force may be removed (a live one by retiring it); a core or pack type never.
          const rows = sorted.map((n) => ({ name: n, text: ownNames.includes(n) ? fresh(n) : n, fresh: isDraft && ownNames.includes(n) && !held.has(n), removable: isDraft && ownNames.includes(n) }));
          return { label: c.label, types: rows.map((r) => r.text), rows };
        });
  const links =
    ontology === null
      ? null
      : (() => {
          const ownLinks = own.filter((e) => e.kind === "link_type").map((e) => e.name);
          const all = new Set([...ontology.links.map((l) => l.name).filter(inModel), ...ownLinks]);
          return [...all].sort(byName).map((n) => (ownLinks.includes(n) ? fresh(n) : n));
        })();
  const diagram = ontology === null ? null : diagramInput(model, own, ontology, held, isDraft, inModel);
  const linkRows =
    ontology === null
      ? null
      : (() => {
          const rows = new Map<string, { name: string; from: string; to: string; fresh: boolean; removable: boolean }>();
          for (const l of ontology.links.filter((x) => inModel(x.name))) rows.set(l.name, { name: l.name, from: l.from.join(", "), to: l.to.join(", "), fresh: false, removable: false });
          for (const e of own.filter((x) => x.kind === "link_type")) {
            rows.set(e.name, { name: e.name, from: e.from_type ?? "", to: e.to_type ?? "", fresh: isDraft && !held.has(e.name), removable: isDraft });
          }
          return [...rows.values()].sort((p, q) => byName(p.name, q.name));
        })();
  const changes = isDraft
    ? [
        ...own.filter((e) => e.kind === "entity_type" && !held.has(e.name)).map((e) => e.name).sort(byName),
        ...own.filter((e) => e.kind === "link_type" && !held.has(e.name)).map((e) => e.name).sort(byName),
      ]
    : [];
  return { packs, classes, links, linkRows, lists: [...model.reference_lists], diagram, changes };
}

/**
 * The packs a starting point's save sends: each ticked pack at the version the draft already pins it at, else at the version the
 * deployment carries; a ticked pack the deployment does not carry is a problem in words, and nothing is sent. Never a guess.
 */
export function packsTicked(ticked: readonly string[], pins: Record<string, number>, ontology: OntologyRead): { packs: Record<string, number> } | { problem: string } {
  const packs: Record<string, number> = {};
  for (const p of PACKS) {
    if (!ticked.includes(p.name)) continue;
    const version = pins[p.name] ?? ontology.packs[p.name];
    if (version === undefined) return { problem: PANEL_WORDS.notCarriedProblem(p.label) };
    packs[p.name] = version;
  }
  return { packs };
}

/**
 * The diagram's types and links: the deployment's ontology narrowed to the model's packs (as the panels are), with the model's own types
 * added, the draft's new ones marked. A core link runs between each of its From types and each of its To types that are drawn.
 */
function diagramInput(
  model: PanelModel,
  own: readonly Extension[],
  ontology: OntologyRead,
  held: ReadonlySet<string>,
  isDraft: boolean,
  inModel: (name: string) => boolean,
): DiagramInput {
  const label = (pole: string): string => CLASSES.find((c) => c.value === pole)?.label ?? pole;
  const entities = new Map<string, { name: string; cls: string; fresh: boolean }>();
  for (const t of ontology.entities) if (inModel(t.name)) entities.set(t.name, { name: t.name, cls: label(t.pole), fresh: false });
  for (const e of own.filter((x) => x.kind === "entity_type")) entities.set(e.name, { name: e.name, cls: label(e.pole_class ?? ""), fresh: isDraft && !held.has(e.name) });
  const links: { name: string; from: string; to: string; fresh: boolean }[] = [];
  for (const l of ontology.links.filter((x) => inModel(x.name))) {
    for (const from of l.from) for (const to of l.to) if (entities.has(from) && entities.has(to)) links.push({ name: l.name, from, to, fresh: false });
  }
  for (const e of own.filter((x) => x.kind === "link_type")) {
    if (e.from_type && e.to_type) links.push({ name: e.name, from: e.from_type, to: e.to_type, fresh: isDraft && !held.has(e.name) });
  }
  void model;
  return { entities: [...entities.values()], links };
}
