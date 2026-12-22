// The Domain model page's own words (0.7.5, the owner's brief of 13 December 2026: the prototype's "Domain model" screen): one heading
// with the dataset's name, the Live and Draft tags, the four actions, the three boxes and the Versions box. The words of each box's
// content come from `modelPanels.ts` and `modelLiveWords.ts`; these are the page's own. British English. No person's id is ever a
// word of this page: `personWords` says "you" for the reader and "another person" for anyone else (the Conduit's model and versions
// reads give an id and no name, so naming a person needs a read of people the page does not have: said in the report).

export const MODEL_PAGE_WORDS = {
  where: "Domain model",
  heading: (dataset: string): string => `Domain model for ${dataset}`,
  liveTag: (version: number): string => `Live: version ${version}`,
  noLiveTag: "No live version yet",
  draftTag: (version: number): string => `Draft open: version ${version}`,
  noDraftTag: "No draft open",
  intro: "Every pipeline that loads this dataset maps into this model. Editing never changes what runs until you make the draft live.",
  seeImpact: "See the impact",
  makeLive: "Make live",
  discard: "Discard draft",
  showYaml: "Show YAML",
  typesDetail: "Each type in detail: its class, identifiers and matching rule",
  startPins: "Pin the packs' versions",
  addEntity: "Add an entity type",
  // v9's one-line adds (izi 074, p44): "New entity type", "Sits under", Add; "New link type", "From", "To", Add. The button says what it adds to a screen reader.
  quickEntity: "New entity type",
  sitsUnder: "Sits under",
  quickAddEntity: 'Add<span class="app-visually-hidden"> entity type</span>',
  quickLink: "New link type",
  quickFrom: "From",
  quickTo: "To",
  quickAddLink: 'Add<span class="app-visually-hidden"> link type</span>',
  addProperty: "Add a property or identifier",
  addLink: "Add a link type",
  linkTypesLabel: "Link types",
  listsUnread: "The dataset's reference lists could not be read just now.",
  addList: "Add a list from CSV",
  versionsHeading: "Versions",
  versionsUnread: "The versions could not be read just now.",
  noVersions: "No version has been made live yet.",
  versionsLink: "Open a draft from a previous version",
  note: "Change a type a deployed pipeline writes, and that pipeline is marked 'needs attention' and its schedule pauses until it is tested and deployed again.",
  you: "you",
  someone: "another person",
  /** One reference list as a line: its name and kind, its rows, its version and what uses it. The kind is not on the Conduit's read: it is
   * which list this is (`LIST_KINDS`), so the reference lists say "lookup" and the screening lists "screening", with no server change. */
  listLine: (name: string, rows: number | null, version: number | null, usedBy: readonly string[] | null): string => {
    const size = version === null || rows === null ? "no rows yet" : `${rows.toLocaleString("en-GB")} ${rows === 1 ? "row" : "rows"}, version ${version}`;
    const use = usedBy === null ? "" : usedBy.length === 0 ? ", used by no pipeline" : `, used by ${usedBy.length} ${usedBy.length === 1 ? "pipeline" : "pipelines"}`;
    return `${name} (${LIST_KINDS.reference}): ${size}${use}`;
  },
  /** One version as a line: "Version 4, live since 4 December 2026, added SIM card, by you". */
  versionLine: (version: number, state: "live" | "previous", since: string | null, holds: string, by: string | null): string =>
    `Version ${version}${state === "live" ? ", live" : ""}${since === null ? "" : `${state === "live" ? " since" : ", made live on"} ${since}`}, ${holds}${by === null ? "" : `, by ${by}`}`,
} as const;

/** A list's kind, from which list it is (the owner's ruling of 13 December 2026): the dataset's reference lists are lookups, the
 * deployment's screening lists are screening. The Conduit's list reads carry no kind and gain none. */
export const LIST_KINDS = { reference: "lookup", screening: "screening" } as const;

/** A person as the page can say them: the reader as "you", anyone else by the display name the Conduit read gives
 * (`created_by_name`, `made_live_by_name`), and "another person" only where it gives none. Never the id (rule 7). */
export function personWords(id: string | null | undefined, meId: string | null, name?: string | null): string | null {
  if (id === null || id === undefined || id === "") return null;
  if (meId !== null && id === meId) return MODEL_PAGE_WORDS.you;
  return typeof name === "string" && name !== "" ? name : MODEL_PAGE_WORDS.someone;
}
