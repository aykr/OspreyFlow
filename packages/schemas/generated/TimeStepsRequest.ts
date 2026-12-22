// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type InvestigationScope = string;
export type DatasetScopes = string[];
export type ValidFrom = string;
export type ValidTo = string | null;
export type NodeId = string;
export type NodeIds = NodeId[];
export type EdgeTypes = string[];
export type EdgeId = string;
export type EdgeIds = EdgeId[];
export type EventIds = string[];
export type WeekdayHours = WeekdayHour[] | null;
export type Weekday = number;
export type Hour = number;
export type Scopes = string[];
export type EdgeIds1 = EdgeId[];
export type StepSeconds = number;

/**
 * Which of `filter.node_ids` are the target of an event in each step of `filter.window`, and
 * how many (ADR-087 Amendment 1): the case map's Play in one read, not one per step.
 *
 * The span is `filter.window`, both ends required. It is cut into steps of `step_seconds` from
 * its start: step k is `[valid_from + k * step, valid_from + (k + 1) * step)`, the last ending at
 * `valid_to`, which it includes (the window's ends are included, as `EventFilter`'s always are),
 * so a step is never longer than `step_seconds` and the steps cover the window exactly. A span of
 * more than `TIME_STEPS_MAX` steps is refused whole (`ports.analytics.TimeStepsLimitExceeded`).
 *
 * An event is counted in its step for its target, when its target is one of `filter.node_ids`
 * (a place is where an event is: spec 08's A2, as the map's hotspot cells and dates read it). The
 * access step is in the adapter's query (rule 3): an event the principal may not see, or with an
 * end they may not see, counts in no step.
 */
export interface TimeStepsRequest {
  filter: EventFilter;
  step_seconds: StepSeconds;
  [k: string]: unknown;
}
/**
 * Restricts the event population a method aggregates over. Every
 * field here is a predicate the adapter applies inside its own `WHERE`
 * clause before aggregation, never after (`03_CONDUIT_MIDDLEWARE.md`
 * §6) — `04_VAULT_BACKEND.md` §2 partitions the event tables by
 * `(investigation_scope, month)`, which is why scope is required rather
 * than optional.
 */
export interface EventFilter {
  investigation_scope: InvestigationScope;
  dataset_scopes?: DatasetScopes;
  window?: Interval | null;
  node_ids?: NodeIds;
  edge_types?: EdgeTypes;
  edge_ids?: EdgeIds;
  event_ids?: EventIds;
  value_filters?: ValueFilters;
  weekday_hours?: WeekdayHours;
  inherited?: InheritedEvents | null;
  [k: string]: unknown;
}
export interface Interval {
  valid_from: ValidFrom;
  valid_to?: ValidTo;
  [k: string]: unknown;
}
export interface ValueFilters {
  [k: string]: string[];
}
/**
 * One cell of the weekly view (ADR-130 decision 2): the weekday (0 = Monday) and the hour
 * (0-23), read in UTC, the numbering the `weekday_hour` histogram buckets by.
 */
export interface WeekdayHour {
  weekday: Weekday;
  hour: Hour;
  [k: string]: unknown;
}
/**
 * Events read from other cases beside the case's own (ADR-084 Amendment 2). Since L3.2 no
 * case reads another's (ADR-144 Amendment 1): the Conduit sets `EventFilter.inherited` to `None`
 * on every read and discards a caller's value. The shape is kept for the analytics port, which
 * still honours it: an event under one of `scopes` counts only if its link is one of
 * `edge_ids`, inside `window` when one is given, under the access filter as the case's own.
 */
export interface InheritedEvents {
  scopes?: Scopes;
  edge_ids?: EdgeIds1;
  window?: Interval | null;
  [k: string]: unknown;
}
