/**
 * Removing a type from the draft on the Domain model page (hand-off 079; the owner's p44 of 20 December 2026): the Remove action's words, the
 * confirm step's, and what depends on a type as the page can tell it before anything is sent. v9 draws no remove action, so every word here is
 * an addition, in plain words. The reasons are the Conduit's own (`target_models._refuse_removing_a_type_in_use`), word for word, so the
 * confirm step and a refusal say the same thing. Plain logic; nothing here is a page or a call.
 *
 * 080 (the owner's p44): a type already live is removed by retiring it in the draft (ADR-140 decision 4: never deleted), on the same terms,
 * and not while the dataset holds items of it, which only the Conduit can tell: the confirm step says it will.
 */
import type { Extension } from "./modelWords.js";

export const REMOVE_WORDS = {
  /** The link's words; the type's name follows for a screen reader alone. */
  action: "Remove",
  heading: (name: string) => `Remove ${name} from the draft?`,
  nothing: (name: string) => `Nothing depends on ${name}: no pipeline of this dataset writes it and no link type uses it.`,
  draftOnly: (name: string, version: number) => `This changes only the draft, version ${version}. The next version made live will not have ${name}.`,
  // 080: a live type, retired.
  liveRetired: (name: string, version: number) =>
    `${name} is live, so it is retired in the draft, version ${version}: the next version made live will not have it. Items already loaded are not deleted.`,
  itemsRule: "It cannot be retired while this dataset holds items of it: if it does, the removal is refused when it is sent.",
  retired: (name: string, version: number) => `${name} is retired in the draft, version ${version}. Nothing that runs changes until the draft is made live.`,
  button: (name: string) => `Remove ${name}`,
  cancel: "Cancel",
  inUse: (name: string) => `${name} cannot be removed while anything depends on it:`,
  firstThose: "Remove or change those first.",
  refused: (name: string) => `${name} cannot be removed while anything depends on it.`,
  pipelinesUnread: (name: string) =>
    `The pipelines could not be read, so this page cannot say whether one writes ${name}. If one does, the removal is refused when it is sent.`,
  notRemovable: (name: string) => `${name} is not a type of this draft's own, so it cannot be removed here. Nothing was changed.`,
  removed: (name: string, version: number) => `${name} is removed from the draft, version ${version}. Nothing that runs changes until the draft is made live.`,
  writes: (label: string, name: string) => `The pipeline "${label}" writes ${name}.`,
  from: (link: string, name: string) => `The link type ${link} goes from ${name}.`,
  to: (link: string, name: string) => `The link type ${link} goes to ${name}.`,
  on: (property: string, name: string) => `The property ${property} is on ${name}.`,
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The entity and link types a pipeline's row template writes, as the registry gives it. */
function writesOf(pipeline: unknown): Set<string> {
  const p = isObject(pipeline) ? pipeline : {};
  const t = isObject(p["row_template"]) ? p["row_template"] : {};
  const types = [...(Array.isArray(t["entities"]) ? t["entities"] : []), ...(Array.isArray(t["edges"]) ? t["edges"] : [])];
  return new Set(types.filter(isObject).map((e) => text(e["type"])).filter((n) => n !== ""));
}

/** Whether `name` is an entity or link type of the draft's own, in force: the kind Remove is for (since 080, a live one too, retired). */
export function removable(name: string, draft: readonly Extension[], _live: readonly Extension[] = []): boolean {
  return draft.some((e) => e.name === name && (e.kind === "entity_type" || e.kind === "link_type") && (e.retired_in === null || e.retired_in === undefined));
}

/** 080: whether `name` is live already, so removing it retires it in the draft rather than leaving it out. */
export function isLive(name: string, live: readonly Extension[]): boolean {
  return live.some((e) => e.name === name);
}

/**
 * What depends on `name`, in the Conduit's words and order: the dataset's pipelines that write it (by label, from the registry as the person
 * reads it: `null` when it was not read), then the draft's link types that go from or to it, then its properties.
 */
export function dependants(name: string, draft: readonly Extension[], pipelines: readonly unknown[] | null): { reasons: string[]; pipelinesUnread: boolean } {
  const labels = pipelines === null ? [] : [...new Set(pipelines.filter((p) => writesOf(p).has(name)).map((p) => text((p as Record<string, unknown>)["label"])))].sort();
  const reasons = labels.map((label) => REMOVE_WORDS.writes(label, name));
  for (const e of draft) {
    if (e.retired_in !== null && e.retired_in !== undefined) continue;
    if (e.kind === "link_type" && e.from_type === name) reasons.push(REMOVE_WORDS.from(e.name, name));
    else if (e.kind === "link_type" && e.to_type === name) reasons.push(REMOVE_WORDS.to(e.name, name));
    else if (e.kind === "property" && e.on_type === name) reasons.push(REMOVE_WORDS.on(e.name, name));
  }
  return { reasons, pipelinesUnread: pipelines === null };
}
