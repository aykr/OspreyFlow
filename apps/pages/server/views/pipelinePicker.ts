/**
 * The pipeline picker on Load rules, Test before loading and Deploy and run now (hand-off sol 007 p58, p60, p62; sol 014): the dataset's
 * pipelines as one list table (pattern 4, `ui/listTable.njk`), a row each: its name and sentence, its state, its version, and the one
 * action the page offers. The words are written once here; each page gives only its action's name.
 */
export interface PickerRow {
  name: string;
  status: string;
  version: string;
  kind: "neutral" | "info" | "good" | "warning" | "bad";
  href: string;
}

export interface PickerWords {
  caption: string;
  columns: { pipeline: string; state: string; version: string; action: string };
  action: string;
}

/** The colour is only a help: the state's words always stand beside it. */
const KINDS: Record<string, PickerRow["kind"]> = { deployed: "good", "needs attention": "warning", draft: "neutral", "previous version": "neutral" };

export function pickerRow(row: { name: string; status: string; version: string }, href: string): PickerRow {
  return { name: row.name, status: row.status, version: row.version, kind: KINDS[row.status] ?? "neutral", href };
}

export function pickerWords(action: string): PickerWords {
  return { caption: "The pipelines of this dataset", columns: { pipeline: "Pipeline", state: "State", version: "Version", action: "Action" }, action };
}
