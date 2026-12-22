/**
 * Probable-match rules' words and plain logic (0.7.6 item P.B p; ADR-021 Amendment 1; D-194). On screen these are "Probable-match
 * rules" (the schema's own naming: "Matching rule" stays the domain model's identity match at load). A rule is a call of a function
 * in the closed registry on one of the type's own properties (`packages/ontology/resolution_functions.py`), never an expression
 * (rule 8): the page says each in words, and its form chooses the function and the property, never types them.
 */

/** One type's rules as `GET …/probable-match-rules` answers them. */
export interface TypeRules {
  entity_type: string;
  blocking: string[];
  comparisons: string[];
  version: number;
  set_by: string | null;
  set_at: string | null;
  reason: string | null;
  library: string;
}

export interface RulesList {
  rules: TypeRules[];
  blocking_functions: string[];
  comparison_functions: string[];
  library: string;
}

/** A call's function and its one property, or null for one the page cannot read (said as it is, never guessed). */
export function callOf(expr: string): { fn: string; property: string } | null {
  const m = /^([a-z_][a-z0-9_]*)\(([^(),]*)\)$/.exec(expr.trim());
  return m === null ? null : { fn: m[1] as string, property: (m[2] as string).trim() };
}

/** What each registered function says, by the place it is used in. An unknown one is named as it is. */
const BLOCKING_SAID: Record<string, (p: string) => string> = {
  exact: (p) => `${p} is the same`,
  soundex: (p) => `${p} sounds alike`,
  year: (p) => `${p} has the same year`,
};
const COMPARISON_SAID: Record<string, (p: string) => string> = {
  exact: (p) => `${p} is the same`,
  jaro_winkler: (p) => `${p} is similar (Jaro-Winkler)`,
  levenshtein: (p) => `${p} is a few edits apart (Levenshtein)`,
};
/** The function's name in the form's choices. */
export const FUNCTION_NAMES: Record<string, string> = {
  exact: "Is the same",
  soundex: "Sounds alike (Soundex)",
  year: "Has the same year",
  jaro_winkler: "Is similar (Jaro-Winkler)",
  levenshtein: "Is a few edits apart (Levenshtein)",
};

export function callSaid(expr: string, place: "blocking" | "comparison"): string {
  const call = callOf(expr);
  const said = call === null ? undefined : (place === "blocking" ? BLOCKING_SAID : COMPARISON_SAID)[call.fn];
  return call === null || said === undefined ? expr : said(call.property);
}

export const PROBABLE_MATCH_WORDS = {
  title: "Load data · Probable-match rules",
  heading: "Probable-match rules",
  intro:
    "How the service finds two records that may be the same thing. Records are compared only where a blocking rule holds, then scored on the comparisons. A probable match is a link marked inferred, never a merge, until a person confirms it.",
  library: (library: string) => `Probable matches are scored with ${library}.`,
  caption: "Each type's probable-match rules",
  columns: ["Type", "Records are compared when", "They are scored on", "Version", "Actions"],
  ownOntology: "The deployment's own",
  version: (n: number, by: string | null, at: string | null, reason: string | null) =>
    `Version ${n}${by ? `, by ${by}` : ""}${at ? ` on ${at.slice(0, 10)}` : ""}${reason ? `: “${reason}”` : ""}`,
  change: (type: string) => `Change the rules for ${type}…`,
  noTypes: "No type in this dataset has probable matches to set rules for.",
  refusedWhat: "Reading the probable-match rules",
  unreadable: "The probable-match rules could not be read just now. Try again in a few minutes.",
  // The form.
  formHeading: (type: string) => `Change the rules for ${type}`,
  formIntro: "Choose a function and one of the type's properties for each rule. Leave a rule's function blank to remove it.",
  blockingLegend: "Records are compared when",
  comparisonLegend: "They are scored on",
  functionLabel: (n: number) => `Rule ${n}: function`,
  propertyLabel: (n: number) => `Rule ${n}: property`,
  noFunction: "None",
  noProperty: "Choose a property",
  moreBlocking: "Add another blocking rule",
  moreComparison: "Add another comparison",
  reasonLabel: "Why? (optional)",
  reasonHint: "Kept with this version, and shown in the list.",
  save: (next: number) => `Save as version ${next}`,
  cancel: "Cancel",
  saved: "Probable-match rules saved",
  // The page's own checks, before anything is sent.
  halfChosen: "Choose a property for each rule, or leave its function blank.",
  noBlocking: "Choose at least one blocking rule.",
  noComparison: "Choose at least one comparison.",
  failed: "The rules could not be saved just now. Nothing was changed. Try again in a few minutes.",
  problemTitle: "There is a problem",
} as const;
