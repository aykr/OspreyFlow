/** The words of Releases, the list page (sol2 001; the prototype's `R.releases`; 0.7.6 item 8.15p). British English. */
export const RELEASES_LIST_WORDS = {
  title: "Load data · Releases",
  intro: "A release is a named set of this dataset's model, pipelines and lists, so the same set-up can be moved to another environment or kept as a record.",
  caption: "Releases exported from or brought into this dataset, newest first",
  columns: ["Release", "Made", "Domain model", "Pipelines", "Where it came from"],
  noneMade: "No release has been exported from this dataset or brought into it yet.",
  /** Rule 7: whether any was left out, never how many. */
  withheld: "Some releases are not shown, because they hold a pipeline marked above what you may view.",
  unreadable: "The releases could not be read just now. Try again in a few minutes.",
  readWhat: "Reading the releases",
  readAgain: "Read the releases again",
  release: (name: string, version: string) => `${name}, version ${version}`,
  made: (when: string, by: string) => `${when}, by ${by}`,
  modelVersion: (n: number) => `Version ${n}`,
  notRecorded: "Not recorded",
  noPipeline: "None",
  pipeline: (label: string, version: number) => `${label} (version ${version})`,
  direction: { exported: "Exported", imported: "Brought in" } as Readonly<Record<string, string>>,
  where: "To make a release, or to bring one in from another environment, use",
  publish: "Publish and export",
  // Hand-off 058 part 1 (D-052): Promote is the export on this install and the import, with its preview, on the live one.
  promote: "A release moves between installs as a file: export it on this install, then, on the live install, Promote to live shows what would change and brings it in.",
  promoteButton: (name: string, version: string) => `Promote ${name} ${version} to live`,
  noDataset: "No dataset is open, so there is no release to list.",
} as const;

/** One release as the list's row (`DatasetReleaseRecord`, read strictly: a row the page cannot read leaves the list unread). */
export interface ReleaseRow {
  direction: string;
  name: string;
  version: string;
  recorded_by: string;
  recorded_at: string;
  model_version: number | null;
  pipelines: { label: string; version: number }[];
  origin: string;
}

const str = (v: unknown): v is string => typeof v === "string";

/** `GET /v1/datasets/{d}/releases` read whole, or `undefined` for an answer the page cannot read (said as unreadable, never as none). */
export function readReleases(value: unknown): { rows: ReleaseRow[]; withheld: boolean } | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body["releases"]) || typeof body["withheld"] !== "boolean") return undefined;
  const rows: ReleaseRow[] = [];
  for (const raw of body["releases"] as unknown[]) {
    if (typeof raw !== "object" || raw === null) return undefined;
    const r = raw as Record<string, unknown>;
    if (!str(r["direction"]) || !str(r["name"]) || !str(r["version"]) || !str(r["recorded_by"]) || !str(r["recorded_at"]) || !str(r["origin"])) return undefined;
    if (Number.isNaN(Date.parse(r["recorded_at"]))) return undefined;
    const model = r["model_version"];
    if (model !== null && model !== undefined && !(typeof model === "number" && Number.isInteger(model))) return undefined;
    const pipelines = Array.isArray(r["pipelines"]) ? (r["pipelines"] as unknown[]) : [];
    const named: { label: string; version: number }[] = [];
    for (const p of pipelines) {
      const q = p as Record<string, unknown> | null;
      if (q === null || typeof q !== "object" || !str(q["label"]) || typeof q["version"] !== "number") return undefined;
      named.push({ label: q["label"], version: q["version"] });
    }
    rows.push({
      direction: r["direction"],
      name: r["name"],
      version: r["version"],
      recorded_by: r["recorded_by"],
      recorded_at: r["recorded_at"],
      model_version: typeof model === "number" ? model : null,
      pipelines: named,
      origin: r["origin"],
    });
  }
  return { rows, withheld: body["withheld"] };
}
