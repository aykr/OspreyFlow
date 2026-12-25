// The Glass's side of ADR-052 (owner, 29 September 2026: "I don't yet see any option for selecting
// the dataset / case that I want to work on"). This lists the cases an account holds a level on
// and creates a named one. It enforces nothing: the Conduit does (ADR-050), and answers a case the
// account may not see with the same "not found" as one that does not exist. Plain TypeScript: nothing
// here touches the page or the tab's storage, so a server-rendered page can use it as the Glass does.
// What does (opening a case, which remembers it in the tab) is `investigation/caseNavigation.ts` in the
// workspace.
import { utcStamp } from "../time/utcStamp";

export type AccessLevel = "viewer" | "editor" | "author";

/** ADR-126: a domain pack a case can carry. Written by hand, since these types sit outside
 * `schemas-check`; the Conduit's `DomainPack` (`packages/schemas/domain.py`) is the one definition,
 * and an empty list is the POLE core model alone. */
export type DomainPack = "fibo" | "niem" | "stix";

/** The packs a case can carry, in the catalogue's order, with the Studio's labels (the Conduit's
 * `pack_catalogue`; `test_case_seed_packs.py` holds the two in step). Written by hand, as above. */
export const DOMAIN_PACKS: readonly { name: DomainPack; label: string }[] = [
  { name: "fibo", label: "Financial fraud and AML (FIBO)" },
  { name: "niem", label: "Crime case analysis (NIEM)" },
  { name: "stix", label: "Cyber threat analytics (STIX 2.1)" },
];

/** What an empty list of packs is called: the core model alone. */
export const POLE_LABEL = "Bespoke POLE (the core model)";

/** The packs in the catalogue's order, once each: what is sent and what is shown. */
export function sortedDomains(domains: readonly DomainPack[]): DomainPack[] {
  return DOMAIN_PACKS.map((p) => p.name).filter((name) => domains.includes(name));
}

/** The packs named by label, or the POLE core model when there are none. */
export function domainLabels(domains: readonly DomainPack[]): string {
  const held = DOMAIN_PACKS.filter((p) => domains.includes(p.name));
  return held.length > 0 ? held.map((p) => p.label).join(", ") : POLE_LABEL;
}

export interface CaseListing {
  id: string;
  name: string;
  level: AccessLevel;
  created_at: string;
  created_by: string;
  /** ADR-126: the case's domain packs, sorted; empty is the POLE core model. Every reader of the
   * case may see it: it says what kind of case it is, never what it holds. */
  domains?: DomainPack[];
  /** This account has closed the case's tab (ADR-084). Says nothing about anyone else's view. */
  tab_hidden?: boolean;
  /** ADR-099: the names of the datasets the case reads, in order. */
  datasets?: string[];
  /** Their ids, in the same order, so a name is shown with its id (ADR-099 Amendment 6). */
  dataset_ids?: string[];
}

/** A body of data held by the unit (ADR-099): the Enron corpus, Fixture Corp, a Studio load's. */
export interface Dataset {
  id: string;
  name: string;
  owning_unit: string;
  /** ADR-099 Amendment 12: a source, or a composite read as its members. An analyst layer is never
   * sent to the Glass (ADR-143 decision 1). Older Conduits send neither field. */
  kind?: "source" | "composite";
  members?: string[];
}

/** What a new case reads (ADR-099 Amendment 12 item 6): one existing dataset, or a new one named
 * here. There is no third choice: the Conduit no longer gives a case a dataset of its own. */
export type CaseData = { datasetId: string } | { newDatasetName: string };

/** The datasets of the caller's unit, for a new case to name. */
export async function listDatasets(apiBaseUrl: string, bearerToken: string): Promise<Dataset[]> {
  const response = await fetch(`${apiBaseUrl}/v1/datasets`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  if (!response.ok) throw new Error(`Could not load the datasets (${response.status}).`);
  return (await response.json()) as Dataset[];
}


/** What a case is called on screen. A case made before names existed has none; it is shown as
 * untitled with when it was made, never as an empty button. */
/** ADR-115 Amendment 1 point 5 (the owner's ruling of 13 October 2026): a case's scope is the
 * datasets it reads (ADR-099), shown as a mono badge beside its name — the first by name, then how
 * many more — with all of them named in its title. Unknown datasets: no badge. */
export function scopeBadge(datasets: readonly string[] | undefined): { text: string; title: string } | null {
  if (datasets === undefined) return null;
  if (datasets.length === 0) return { text: "NO DATA", title: "This case reads no dataset" };
  const [first, ...rest] = datasets;
  const named = rest.length === 0 ? first! : `${datasets.slice(0, -1).join(", ")} and ${datasets.at(-1)}`;
  return {
    text: rest.length === 0 ? first!.toUpperCase() : `${first!.toUpperCase()} +${rest.length}`,
    title: `This case reads ${named}`,
  };
}

/** What a case with no name is called: the Conduit's own default (`DEFAULT_CASE_NAME`, `services/api/app.py`;
 * `test_govuk_cases_scenario.py` holds the two in step), and how a listing with a blank name is shown. */
export const UNTITLED_CASE = "Untitled case";

export function caseLabel(entry: Pick<CaseListing, "name" | "created_at">): string {
  const name = entry.name.trim();
  if (name) return name;
  const made = new Date(entry.created_at);
  if (Number.isNaN(made.getTime())) return UNTITLED_CASE;
  return `${UNTITLED_CASE} · created ${utcStamp(made)}`;
}

/** Named cases first, then untitled ones; newest first within each. */
export function orderCases(cases: readonly CaseListing[]): CaseListing[] {
  return [...cases].sort((a, b) => {
    const named = Number(Boolean(b.name.trim())) - Number(Boolean(a.name.trim()));
    if (named !== 0) return named;
    return b.created_at.localeCompare(a.created_at);
  });
}



/** The URL the Glass already reads on load (`initialInvestigationId`). */
export function caseUrl(id: string, view?: "ingest" | "questions", caseView?: string): string {
  // `from=case` makes the Glass sign back in by itself: the reload drops the in-memory sign-in
  // (`auth/launcherHandoff.ts`), and without it the person met the sign-in screen after every switch.
  const base = `/?investigation=${encodeURIComponent(id)}&from=case`;
  const withView = view ? `${base}&view=${view}` : base;
  // ADR-144: a case opened on one of its views (`case_view`), shown as a lens on it.
  return caseView ? `${withView}&case_view=${encodeURIComponent(caseView)}` : withView;
}

/** How a dataset is offered in a choice: its name, and for a composite how many it joins. */
export function datasetChoiceLabel(dataset: Dataset): string {
  const joins = dataset.kind === "composite" ? (dataset.members?.length ?? 0) : 0;
  return joins > 0 ? `${dataset.name} (a composite of ${joins} datasets)` : dataset.name;
}

/** Where a case's domain models come from (ADR-126 Amendment 2), the one sentence that says it, in the "domain model" wording:
 * the React panel (`CaseDomains.tsx`) and the GOV.UK settings page (slice GR1f1) both import it from here. The Conduit refuses a
 * change of packs through a case (409 `packs_from_the_model`), so neither offers one. */
export const FROM_THE_DATASET = "These come from the dataset's domain model, and change there, in the Ingest Studio.";

/** A dataset as the Glass names it: its name, and its id only when two of the reader's datasets share a name, so they can be told
 * apart (ADR-099 Amendment 18, which replaces decision 4 of Amendment 6; the owner's word of 14 December 2026). `all` is the reader's
 * datasets as the page already holds them. A clash ignores case and spacing, as the unit's unique-name rule does. An id of twelve
 * characters or fewer (the seeds' `enron`) is shown whole; a longer one (a ULID) by its last five. */
export function datasetLabel(id: string, name: string, all: readonly { id: string; name: string }[] = []): string {
  const same = (text: string): string => text.trim().replace(/\s+/g, " ").toLowerCase();
  const clash = all.some((other) => other.id !== id && same(other.name) === same(name));
  return clash ? `${name} \u00b7 ${id.length <= 12 ? id : `\u2026${id.slice(-5)}`}` : name;
}


