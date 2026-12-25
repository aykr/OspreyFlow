// AUTO-GENERATED — do not edit by hand.
// Source: packages/schemas/domain.py, analytics.py, ingest.py, profile.py, model.py and compute.py, via generate_ts.py
export type ListName = string;
export type Source =
  "ofac_sdn" | "ofsi_consolidated" | "un_consolidated" | "eu_consolidated" | "opensanctions" | "uk_sanctions_list";
export type Location = string;
export type Dataset = string | null;
export type Synthetic = boolean;
export type Licence = string;
export type LicenceConfirmed = boolean;
export type LicenceNote = string | null;
export type ClosedNote = string | null;
export type Version = string | null;
export type Entries = number;
export type UpdatedAt = string | null;
export type AttemptedAt = string | null;
export type Failure = string | null;
export type Every = "daily" | "weekly";
export type Hour = number;
export type Weekday = number | null;
export type ScheduleWords = string | null;
export type ScheduleOwner = string | null;
export type NextRefresh = string | null;
export type Id = string;
export type Kind = "screens_customers";
export type Lists = ScreeningListStatus[];
export type CanManage = false;
export type LoadDataLists = DeploymentList[] | null;
export type Id1 = string;
export type Name = string;
export type Template =
  | "ofac_sdn"
  | "ofsi_consolidated"
  | "uk_sanctions_list"
  | "un_consolidated"
  | "eu_consolidated"
  | "opensanctions"
  | "blank";
export type Location1 = string;
export type Ref = string;
export type PrimaryName = string;
export type Aliases = string | null;
export type DateOfBirth = string | null;
export type Nationality = string | null;
export type Identifiers = string | null;
export type Programme = string | null;
export type Separator = "|" | ";" | ",";
export type EntityType = ("Person" | "Organisation") | null;
export type EntityTypeColumn = string | null;
export type Listing = "sanction" | "pep" | "adverse_media";
export type Dataset1 = string | null;
export type Synthetic1 = boolean;
export type Licence1 = string;
export type LicenceConfirmed1 = boolean;
export type LicenceNote1 = string | null;
export type Version1 = number;
export type Entries1 = number;
export type UpdatedAt1 = string | null;
export type AttemptedAt1 = string | null;
export type Failure1 = string | null;
export type ScheduleWords1 = string | null;
export type NextRefresh1 = string | null;
export type CreatedBy = string;
export type CreatedAt = string;
export type Kind1 = "named_by_rules";

/**
 * The Lists screen for a reader of the alert queue, and (D1) the Load data lists for whoever
 * may load them (`kind=named_by_rules`): the lists alone. No refreshes — their
 * counts of customers re-screened and alerts raised are for whoever may load lists, in their own
 * unit (rule 7) — and no field that could hold them, so the route cannot send them, not merely
 * does not.
 */
export interface ScreeningListsOverview {
  lists: Lists;
  can_manage?: CanManage;
  load_data_lists?: LoadDataLists;
  [k: string]: unknown;
}
/**
 * One list as the Lists screen shows it: its version, entries, last update and the failure of
 * its last attempt, in words.
 */
export interface ScreeningListStatus {
  list_name: ListName;
  source: Source;
  location: Location;
  dataset?: Dataset;
  synthetic: Synthetic;
  licence: Licence;
  licence_confirmed?: LicenceConfirmed;
  licence_note?: LicenceNote;
  closed_note?: ClosedNote;
  version?: Version;
  entries?: Entries;
  updated_at?: UpdatedAt;
  attempted_at?: AttemptedAt;
  failure?: Failure;
  schedule?: ListSchedule | null;
  schedule_words?: ScheduleWords;
  schedule_owner?: ScheduleOwner;
  next_refresh?: NextRefresh;
  id?: Id;
  kind?: Kind;
  [k: string]: unknown;
}
/**
 * A screening list's refresh schedule (ADR-133 Amendment 3, item 4): every day, or every week
 * on one day, at a whole hour, read in Europe/London. That a weekly one names its day, and a daily
 * one none, is checked by `services/api/list_schedule.check_list_schedule`, so the route says it
 * in words.
 */
export interface ListSchedule {
  every?: Every;
  hour?: Hour;
  weekday?: Weekday;
}
/**
 * A deployment-wide screening list as Studio › Sources shows it.
 */
export interface DeploymentList {
  id: Id1;
  name: Name;
  template: Template;
  location: Location1;
  mapping?: BlankListMapping | null;
  dataset?: Dataset1;
  synthetic?: Synthetic1;
  licence: Licence1;
  licence_confirmed?: LicenceConfirmed1;
  licence_note?: LicenceNote1;
  version?: Version1;
  entries?: Entries1;
  updated_at?: UpdatedAt1;
  attempted_at?: AttemptedAt1;
  failure?: Failure1;
  schedule?: ListSchedule | null;
  schedule_words?: ScheduleWords1;
  next_refresh?: NextRefresh1;
  created_by: CreatedBy;
  created_at: CreatedAt;
  kind?: Kind1;
  [k: string]: unknown;
}
/**
 * A client's own list, mapped field by field: each screening field is one of the file's
 * columns, or none. A person or an organisation is either one for every row, or read from a
 * column whose cells must say `Person` or `Organisation` (any other value refuses its row).
 */
export interface BlankListMapping {
  ref: Ref;
  primary_name: PrimaryName;
  aliases?: Aliases;
  date_of_birth?: DateOfBirth;
  nationality?: Nationality;
  identifiers?: Identifiers;
  programme?: Programme;
  separator?: Separator;
  entity_type?: EntityType;
  entity_type_column?: EntityTypeColumn;
  listing?: Listing;
}
